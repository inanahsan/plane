# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Lists report the points of work items that are not loaded yet, so group headers can show the full total."""

import pytest
from rest_framework import status

from plane.db.models import Estimate, EstimatePoint, Issue, IssueAssignee, Project, ProjectMember, State


@pytest.fixture
def project(workspace, create_user):
    project = Project.objects.create(name="P", identifier="P", workspace=workspace, created_by=create_user)
    ProjectMember.objects.create(project=project, member=create_user, workspace=workspace, role=20)
    common = {"project": project, "workspace": workspace}
    todo = State.objects.create(name="Todo", color="#000000", default=True, **common)
    done = State.objects.create(name="Done", color="#000000", group="completed", **common)
    old = Estimate.objects.create(name="Old", type="points", **common)
    estimate = Estimate.objects.create(name="E", type="points", last_used=True, **common)
    project.estimate = estimate
    project.save()
    points = {v: EstimatePoint.objects.create(estimate=estimate, key=1, value=v, **common) for v in ["0.5", "2", "8"]}
    points["old"] = EstimatePoint.objects.create(estimate=old, key=1, value="99", **common)
    # newest first in the list: Todo loads 8, then 2, 0.5, one without points and one on a retired estimate
    for state, value in [(todo, "old"), (todo, None), (todo, "0.5"), (todo, "2"), (todo, "8"), (done, "2")]:
        issue = Issue.objects.create(name="A", state=state, estimate_point=points.get(value), **common)
        IssueAssignee.objects.create(issue=issue, assignee=create_user, **common)
    return project


@pytest.mark.contract
@pytest.mark.django_db
class TestGroupPoints:
    def get(self, client, project, **params):
        url = f"/api/workspaces/{project.workspace.slug}/projects/{project.id}/issues/"
        response = client.get(url, {"order_by": "-created_at", "per_page": 1, **params})
        assert response.status_code == status.HTTP_200_OK
        return response.data

    def test_grouped_by_state(self, session_client, project):
        results = self.get(session_client, project, group_by="state_id")["results"]
        names = {str(s.id): s.name for s in State.objects.filter(project=project)}
        assert {names[k]: v["unloaded_points"] for k, v in results.items()} == {"Todo": 2.5, "Done": 0}

    def test_grouped_by_assignee(self, session_client, project, create_user):
        results = self.get(session_client, project, group_by="assignees__id")["results"]
        assert results[str(create_user.id)]["unloaded_points"] == 10.5

    @pytest.mark.parametrize("page, expected", [(0, 10.5), (1, 2.5), (2, 0.5), (3, 0)])
    def test_ungrouped_pages(self, session_client, project, page, expected):
        assert self.get(session_client, project, cursor=f"1:{page}:0")["unloaded_points"] == expected

    def test_loaded_rows_without_points(self, session_client, project, create_user):
        """The first rows having no points must not shift which rows count as loaded."""
        todo = State.objects.get(project=project, name="Todo")
        Issue.objects.create(name="Newest", state=todo, project=project, workspace=project.workspace)
        results = self.get(session_client, project, group_by="state_id")["results"]
        assert results[str(todo.id)]["unloaded_points"] == 10.5
