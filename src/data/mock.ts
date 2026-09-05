export type Project = {
  id: string;
  name: string;
  description: string;
  status: 'Active' | 'Planning' | 'Complete';
  progress: number;
  tasks: number;
};

export const projects: Project[] = [
  { id: 'p1', name: 'American Classics', description: 'Classic American vehicle catalog and garage system.', status: 'Active', progress: 76, tasks: 18 },
  { id: 'p2', name: 'Ocean Shine', description: 'Boat cleaning service platform and customer intake.', status: 'Active', progress: 48, tasks: 11 },
  { id: 'p3', name: 'Nietzsche OS', description: 'The operating system for projects, work, and digital operations.', status: 'Planning', progress: 12, tasks: 32 },
];

export const tasks = [
  { id: 1, title: 'Design Nietzsche OS dashboard', project: 'Nietzsche OS', priority: 'High', due: 'Today', done: false },
  { id: 2, title: 'Review American Classics car data', project: 'American Classics', priority: 'Medium', due: 'Tomorrow', done: false },
  { id: 3, title: 'Prepare Ocean Shine service cards', project: 'Ocean Shine', priority: 'Medium', due: 'Sep 2', done: false },
  { id: 4, title: 'Create initial Supabase schema', project: 'Nietzsche OS', priority: 'High', due: 'Sep 3', done: true },
];

export const activity = [
  { text: 'New project created', detail: 'Nietzsche OS', time: '12 min ago' },
  { text: 'Task completed', detail: 'Create initial Supabase schema', time: '34 min ago' },
  { text: 'Project updated', detail: 'American Classics', time: '1 hr ago' },
  { text: 'System check', detail: 'All core modules operational', time: '2 hrs ago' },
];
