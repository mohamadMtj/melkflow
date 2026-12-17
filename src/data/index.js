import { createMockActivities } from "./activities";
import { createMockCustomers } from "./customers";
import { createMockFollowups } from "./followups";
import { createMockProperties } from "./properties";
import { createMockPreferences, createMockTeam, createMockWorkspace } from "./team";

export const DEMO_DATA_VERSION = 1;
export const DEMO_STORAGE_KEY = "melkflow.demo.v1";

export function createInitialData() {
  return {
    currentUserId: "u-1",
    properties: createMockProperties(),
    customers: createMockCustomers(),
    followups: createMockFollowups(),
    team: createMockTeam(),
    activities: createMockActivities(),
    workspace: createMockWorkspace(),
    preferences: createMockPreferences(),
  };
}
