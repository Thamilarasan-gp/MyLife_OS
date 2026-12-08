export const PRIMARY_TABS = [
  { id: 'index', label: 'Home', route: '/(tabs)' },
  { id: 'planner', label: 'Planner', route: '/(tabs)/planner' },
  { id: 'ai', label: 'AI', route: '/(tabs)/ai' },
  { id: 'finance', label: 'Finance', route: '/(tabs)/finance' },
  { id: 'hub', label: 'Hub', route: '/(tabs)/hub' },
] as const;

export const MYLIFE_MODULES = [
  { id: 'init', section: '01', title: 'App Initialization', screenRange: 'S001-S009', phase: 0 },
  { id: 'onboarding', section: '02', title: 'Onboarding', screenRange: 'S010-S021', phase: 0 },
  { id: 'dashboard', section: '03', title: 'Main Dashboard', screenRange: 'S022-S031', phase: 1 },
  { id: 'relationships', section: '04', title: 'Relationship Manager', screenRange: 'S032-S039', phase: 1 },
  { id: 'career', section: '05', title: 'Career & Email Intelligence', screenRange: 'S040-S049', phase: 3 },
  { id: 'health', section: '06', title: 'Health Manager', screenRange: 'S050-S059', phase: 4 },
  { id: 'finance', section: '07', title: 'Finance Manager', screenRange: 'S060-S069', phase: 2 },
  { id: 'growth', section: '08', title: 'Personal Growth', screenRange: 'S070-S077', phase: 2 },
  { id: 'ops', section: '09', title: 'Daily Operations', screenRange: 'S078-S087', phase: 1 },
  { id: 'ai', section: '10', title: 'AI Assistant & Automation', screenRange: 'S088-S093', phase: 5 },
  { id: 'settings', section: '11', title: 'User Account & Settings', screenRange: 'S094-S102', phase: 5 },
] as const;

export const TOTAL_BLUEPRINT_SCREENS = 102;
