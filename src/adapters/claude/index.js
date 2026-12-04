import { install, status, repair, uninstall } from '../../core/installer.js';
export const claudeAdapter = {
 id:'claude',
 detect(context) { return {supported: true, root: context.root}; },
 install(context) { return install(context); },
 verify(context) { return status(context); },
 repair(context) { return repair(context); },
 uninstall(context) { return uninstall(context); }
};
