/**
 * Client profile setup checklist for the dashboard. Pure and client-safe.
 */
export function getClientSetupChecklist(user) {
  const steps = [
    { id: "name", label: "Add your name", done: Boolean(user?.name?.trim()), href: "/client/settings" },
    { id: "photo", label: "Add a profile photo", done: Boolean(user?.imageUrl), href: "/client/settings" },
    { id: "company", label: "Add your company or brand name", done: Boolean(user?.companyName?.trim()), href: "/client/settings" },
    { id: "about", label: "Write a short about us", done: Boolean(user?.companyAbout?.trim()), href: "/client/settings" },
  ];
  const done = steps.filter((step) => step.done).length;
  return {
    steps,
    done,
    total: steps.length,
    percent: Math.round((done / steps.length) * 100),
    complete: done === steps.length,
  };
}
