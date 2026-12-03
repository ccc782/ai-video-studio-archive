# ChatCut plugin authoring kit

Host version: 0.10.10. Run npm install once, then:

```sh
node author.mjs info
node author.mjs check /absolute/plugin-directory
node author.mjs build /absolute/plugin-directory --out /absolute/workflow.chatcutplugin
```

Read references/guide.md and references/composition.tsx before authoring. These checks compile without executing plugin code. Install the resulting package through Desktop's project-plugin management UI. No ChatCut checkout, native Flux runtime or Electron installation is required for authoring. This kit is version-matched; discover the target host with read_plugin_authoring.
