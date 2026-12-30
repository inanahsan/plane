# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Reviewer filter, the chart data behind dashboard cards, and saving dashboards."""

import json
from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework import status

from plane.db.models import (
    Estimate,
    EstimatePoint,
    Issue,
    IssueAssignee,
    IssueReviewer,
    Project,
    ProjectMember,
    State,
    User,
    WorkspaceMember,
)


@pytest.fixture
def data(workspace, create_user):
    other = User.objects.create(email="other@example.com", username="other", display_name="other")
    project = Project.objects.create(name="P", identifier="P", workspace=workspace, created_by=create_user)
    ProjectMember.objects.create(project=project, member=create_user, workspace=workspace, role=20)
    common = {"project": project, "workspace": workspace}
    todo = State.objects.create(name="Todo", color="#000000", group="unstarted", default=True, **common)
    done = State.objects.create(name="Done", color="#000000", group="completed", **common)
    estimate = Estimate.objects.create(name="E", type="points", **common)
    half = EstimatePoint.objects.create(estimate=estimate, key=1, value="0.5", **common)
    two = EstimatePoint.objects.create(estimate=estimate, key=2, value="2", **common)
    size = EstimatePoint.objects.create(estimate=estimate, key=3, value="XL", **common)
    yesterday = timezone.localdate() - timedelta(days=1)
    late = Issue.objects.create(
        name="late", state=todo, estimate_point=half, target_date=yesterday, **common
    )
    Issue.objects.create(name="open", state=todo, estimate_point=size, **common)
    finished = Issue.objects.create(name="done", state=done, estimate_point=two, target_date=yesterday, **common)
    # "late" has two reviewers; `other` was removed from "done"
    IssueReviewer.objects.create(issue=late, reviewer=other, **common)
    IssueReviewer.objects.create(issue=late, reviewer=create_user, **common)
    IssueReviewer.objects.create(issue=finished, reviewer=other, **common).delete()
    # "late" moved from `other` to the user; "open" lost its only assignee
    IssueAssignee.objects.create(issue=late, assignee=other, **common).delete()
    IssueAssignee.objects.create(issue=late, assignee=create_user, **common)
    IssueAssignee.objects.create(issue=Issue.objects.get(name="open"), assignee=other, **common).delete()
    return {"project": project, "other": other}


@pytest.mark.contract
@pytest.mark.django_db
class TestDashboard:
    def chart(self, client, workspace, **params):
        response = client.get(
            f"/api/workspaces/{workspace.slug}/advance-analytics-charts/", {"type": "custom-work-items", **params}
        )
        assert response.status_code == status.HTTP_200_OK
        return {row["name"]: row["count"] for row in response.data["data"]}

    @pytest.mark.parametrize("level", ["project", "workspace"])
    def test_filter_by_reviewer(self, session_client, workspace, data, level):
        path = f"projects/{data['project'].id}/issues" if level == "project" else "issues"
        response = session_client.get(
            f"/api/workspaces/{workspace.slug}/{path}/",
            {"filters": json.dumps({"reviewer_id__in": str(data["other"].id)})},
        )
        assert response.status_code == status.HTTP_200_OK
        assert [issue["name"] for issue in response.data["results"]] == ["late"]

    def test_chart_status(self, session_client, workspace, data):
        def total(**params):
            return self.chart(session_client, workspace, x_axis="PROJECTS", **params).get("P", 0)

        assert total() == 3
        assert total(status="open") == 2
        assert total(status="completed") == 1
        assert total(status="overdue") == 1

    def test_chart_points_skip_non_numeric_estimates(self, session_client, workspace, data):
        points = {"y_axis": "ESTIMATE_POINT_COUNT"}
        assert self.chart(session_client, workspace, x_axis="PROJECTS", **points) == {"P": 2.5}
        assert self.chart(session_client, workspace, x_axis="STATES", **points) == {"Todo": 0.5, "Done": 2}

    def test_chart_people(self, session_client, workspace, data, create_user):
        me = create_user.display_name
        assert self.chart(session_client, workspace, x_axis="REVIEWER") == {"other": 1, me: 1, "None": 2}
        # removed assignees are not counted, and work items without one stay visible under "None"
        assert self.chart(session_client, workspace, x_axis="ASSIGNEES") == {me: 1, "None": 2}

    @pytest.mark.parametrize("x_axis", ["LABELS", "CYCLES", "MODULES"])
    def test_chart_empty_relations(self, session_client, workspace, data, x_axis):
        assert self.chart(session_client, workspace, x_axis=x_axis) == {"None": 3}
        assert self.chart(session_client, workspace, x_axis=x_axis, group_by="ASSIGNEES") == {"None": 3}

    def test_save_dashboard(self, session_client, workspace, create_user):
        url = f"/api/workspaces/{workspace.slug}/analytic-view/"
        WorkspaceMember.objects.filter(workspace=workspace, member=create_user).update(role=15)
        body = {"name": "Team", "query_dict": {"cards": [{"id": "1"}]}}
        created = session_client.post(url, body, format="json")
        assert created.status_code == status.HTTP_201_CREATED
        detail = f"{url}{created.data['id']}/"

        changed = session_client.patch(detail, {"query_dict": {"cards": []}}, format="json")
        assert changed.status_code == status.HTTP_200_OK
        assert [(d["name"], d["query_dict"]) for d in session_client.get(url).data] == [("Team", {"cards": []})]

        assert session_client.delete(detail).status_code == status.HTTP_204_NO_CONTENT
        assert len(session_client.get(url).data) == 0

    def test_guest_cannot_open_dashboards(self, session_client, workspace, create_user):
        WorkspaceMember.objects.filter(workspace=workspace, member=create_user).update(role=5)
        response = session_client.get(f"/api/workspaces/{workspace.slug}/analytic-view/")
        assert response.status_code == status.HTTP_403_FORBIDDEN
