# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Work items can have several reviewers."""

import pytest
from rest_framework import status

from plane.db.models import Issue, IssueReviewer, Project, ProjectMember, State, User


@pytest.fixture
def project(workspace, create_user):
    project = Project.objects.create(name="P", identifier="P", workspace=workspace, created_by=create_user)
    ProjectMember.objects.create(project=project, member=create_user, workspace=workspace, role=20)
    State.objects.create(name="Todo", color="#000000", project=project, workspace=workspace, default=True)
    return project


@pytest.fixture
def other(workspace, project):
    user = User.objects.create(email="other@example.com", username="other", display_name="other")
    ProjectMember.objects.create(project=project, member=user, workspace=workspace, role=15)
    return user


@pytest.mark.contract
@pytest.mark.django_db
class TestIssueReviewers:
    def url(self, project):
        return f"/api/workspaces/{project.workspace.slug}/projects/{project.id}/issues/"

    def test_create_change_and_clear(self, session_client, project, create_user, other):
        url = self.url(project)
        both = {str(create_user.id), str(other.id)}
        created = session_client.post(url, {"name": "A", "reviewer_ids": list(both)}, format="json")
        assert created.status_code == status.HTTP_201_CREATED
        assert {str(i) for i in created.data["reviewer_ids"]} == both
        detail = f"{url}{created.data['id']}/"

        def patch(body):
            assert session_client.patch(detail, body, format="json").status_code == status.HTTP_204_NO_CONTENT
            return {str(i) for i in session_client.get(detail).data["reviewer_ids"]}

        assert patch({"name": "B"}) == both
        assert patch({"reviewer_ids": [str(other.id)]}) == {str(other.id)}
        assert patch({"reviewer_ids": []}) == set()

    def test_only_project_members_can_review(self, session_client, project, create_user):
        outsider = User.objects.create(email="out@example.com", username="out")
        body = {"name": "A", "reviewer_ids": [str(outsider.id), str(create_user.id)]}
        created = session_client.post(self.url(project), body, format="json")
        assert [str(i) for i in created.data["reviewer_ids"]] == [str(create_user.id)]

    @pytest.mark.parametrize("group_by", [None, "state_id", "assignees__id"])
    def test_list_returns_reviewers(self, session_client, project, create_user, other, group_by):
        body = {"name": "A", "assignee_ids": [str(other.id)], "reviewer_ids": [str(create_user.id), str(other.id)]}
        session_client.post(self.url(project), body, format="json")
        response = session_client.get(self.url(project), {"group_by": group_by} if group_by else {})
        assert response.status_code == status.HTTP_200_OK
        results = response.data["results"]
        issues = [i for g in results.values() for i in g["results"]] if group_by else results
        assert [set(i["reviewer_ids"]) for i in issues] == [{create_user.id, other.id}]

    def test_archived_work_item_keeps_reviewers(self, session_client, project, create_user):
        issue = Issue.objects.create(
            name="A", project=project, workspace=project.workspace, archived_at="2026-01-01", state=State.objects.get()
        )
        IssueReviewer.objects.create(
            issue=issue, reviewer=create_user, project=project, workspace=project.workspace
        )
        response = session_client.get(self.url(project) + f"{issue.id}/archive/")
        assert [str(i) for i in response.data["reviewer_ids"]] == [str(create_user.id)]

    def test_public_api(self, api_key_client, project, create_user, other):
        url = f"/api/v1/workspaces/{project.workspace.slug}/projects/{project.id}/work-items/"
        me, them = str(create_user.id), str(other.id)
        created = api_key_client.post(url, {"name": "A", "reviewers": [me, them]}, format="json")
        assert created.status_code == status.HTTP_201_CREATED
        assert set(created.data["reviewers"]) == {me, them}
        detail = f"{url}{created.data['id']}/"
        assert api_key_client.patch(detail, {"reviewers": [them]}, format="json").status_code == status.HTTP_200_OK
        # the removed reviewer is gone, not just hidden from the app
        assert api_key_client.get(detail).data["reviewers"] == [them]

        outsider = User.objects.create(email="out@example.com", username="out")
        refused = api_key_client.patch(detail, {"reviewers": [str(outsider.id)]}, format="json")
        assert refused.status_code == status.HTTP_400_BAD_REQUEST
