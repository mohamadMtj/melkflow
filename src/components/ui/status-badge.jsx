import {
  CUSTOMER_PRIORITY_META,
  CUSTOMER_STATUS_META,
  FOLLOWUP_STATUS_META,
  TEAM_MEMBER_STATUS_META,
  TEAM_ROLE_META,
  PROPERTY_STATUS_META,
} from "@/data/constants";
import { Badge } from "./badge";

function MetaBadge({ meta, dot = true }) {
  return (
    <Badge tone={meta?.tone || "neutral"} dot={dot}>
      {meta?.label || "—"}
    </Badge>
  );
}

export function PropertyStatusBadge({ status, dot = true }) {
  return <MetaBadge meta={PROPERTY_STATUS_META[status]} dot={dot} />;
}

export function CustomerStatusBadge({ status, dot = true }) {
  return <MetaBadge meta={CUSTOMER_STATUS_META[status]} dot={dot} />;
}

export function CustomerPriorityBadge({ priority, dot = false }) {
  return <MetaBadge meta={CUSTOMER_PRIORITY_META[priority]} dot={dot} />;
}

export function FollowupStatusBadge({ status, dot = true }) {
  return <MetaBadge meta={FOLLOWUP_STATUS_META[status]} dot={dot} />;
}

export function FollowupPriorityBadge({ priority, dot = false }) {
  return <MetaBadge meta={CUSTOMER_PRIORITY_META[priority]} dot={dot} />;
}

export function TeamRoleBadge({ role, dot = false }) {
  return <MetaBadge meta={TEAM_ROLE_META[role]} dot={dot} />;
}

export function TeamMemberStatusBadge({ status, dot = true }) {
  return <MetaBadge meta={TEAM_MEMBER_STATUS_META[status]} dot={dot} />;
}
