# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

"""Work items can still be added to a cycle after it has ended."""

from datetime import timedelta
from unittest.mock import patch

import pytest
from django.utils import timezone
from rest_framework import status

from plane.db.models import Cycle, CycleIssue, Issue, Project, ProjectMember


@pytest.mark.contract
@pytest.mark.django_db
def test_add_issue_to_completed_cycle(session_client, workspace, create_user):
    project = Project.objects.create(name="P", identifier="P", workspace=workspace, created_by=create_user)
    ProjectMember.objects.create(project=project, member=create_user, workspace=workspace, role=20)
    now = timezone.now()
    cycle = Cycle.objects.create(
        name="Done",
        project=project,
        workspace=workspace,
        owned_by=create_user,
        start_date=now - timedelta(days=14),
        end_date=now - timedelta(days=1),
    )
    issue = Issue.objects.create(name="Late", workspace=workspace, project=project)

    with patch("plane.app.views.cycle.issue.issue_activity.delay"):
        response = session_client.post(
            f"/api/workspaces/{workspace.slug}/projects/{project.id}/cycles/{cycle.id}/cycle-issues/",
            {"issues": [str(issue.id)]},
            format="json",
        )

    assert response.status_code == status.HTTP_201_CREATED
    assert CycleIssue.objects.filter(cycle=cycle, issue=issue).exists()
