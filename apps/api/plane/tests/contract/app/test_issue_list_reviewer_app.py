# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""The work item list carries the reviewer, which the list view shows as a column."""

import pytest
from rest_framework import status

from plane.db.models import Issue, Project, ProjectMember, State


@pytest.mark.contract
@pytest.mark.django_db
@pytest.mark.parametrize("group_by", [None, "state_id"])
def test_issue_list_returns_reviewer(session_client, workspace, create_user, group_by):
    project = Project.objects.create(name="P", identifier="P", workspace=workspace, created_by=create_user)
    ProjectMember.objects.create(project=project, member=create_user, workspace=workspace, role=20)
    state = State.objects.create(name="Todo", color="#000000", project=project, workspace=workspace, default=True)
    Issue.objects.create(name="A", workspace=workspace, project=project, state=state, reviewer=create_user)

    response = session_client.get(
        f"/api/workspaces/{workspace.slug}/projects/{project.id}/issues/",
        {"group_by": group_by} if group_by else {},
    )

    assert response.status_code == status.HTTP_200_OK
    results = response.data["results"]
    issues = results[str(state.id)]["results"] if group_by else results
    assert [str(issue["reviewer"]) for issue in issues] == [str(create_user.id)]
