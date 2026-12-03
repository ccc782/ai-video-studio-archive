exports.activate = function activate(context) {
  const ui = context.ui;
  if (!ui) throw new Error("This plugin requires the ui.panel capability");

  ui.registerPanel({
    id: "workspace",
    title: "My workspace",
    mount(element) {
      const heading = document.createElement("h2");
      heading.textContent = "My workspace";
      element.style.padding = "16px";
      element.style.background = "var(--background)";
      element.style.color = "var(--foreground)";
      element.append(heading);
      return () => {
        heading.remove();
      };
    },
  });

  context.commands?.register({
    id: "open-workspace",
    title: "Open my workspace",
    run() {
      ui.openPanel?.("workspace");
    },
  });
};
