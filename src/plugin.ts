import type { PluginAPI as HostApi } from '@super-productivity/plugin-api';

declare const PluginAPI: HostApi;

PluginAPI.registerHeaderButton({
  label: 'Kairos',
  icon: 'schedule',
  onClick: () => PluginAPI.showIndexHtmlAsView(),
});
