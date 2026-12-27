/** Public Starter Kit API for Library, Quick Library, and placement. */
export {
    STARTER_ALL_CATEGORIES,
    STARTER_CATEGORIES,
    STARTER_ITEMS,
    buildStarterObject,
    filterStarterItems,
    getStarterItem,
    listStarterItems,
    starterCategoryLabel,
} from './catalog.js';
export {
    clearStarterGlbCache,
    getStarterGlb,
    getStarterGlbBytes,
    peekStarterGlbBytes,
} from './export.js';
export { measureStarterObject } from './mesh.js';
export {
    ROOM_TEMPLATE_IDS,
    getRoomTemplate,
    listRoomTemplates,
    offsetTemplateLights,
    offsetTemplatePieces,
    roomTemplateViewPose,
    validateRoomTemplate,
} from './roomTemplates.js';
