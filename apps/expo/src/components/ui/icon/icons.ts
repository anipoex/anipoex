import { Icon } from "./icon";

// Symbols typed for one native API (`SFSymbol` records, `NativeTabs`
// `sf`/`md`) stay in their platform file.
export const Icons = {
  // Actions
  edit: Icon.select({
    ios: "pencil",
    android: require("@expo/material-symbols/edit.xml"),
    web: "pencil",
  }),
  add: Icon.select({
    ios: "plus",
    android: require("@expo/material-symbols/add.xml"),
    web: "plus",
  }),
  refresh: Icon.select({
    ios: "arrow.clockwise",
    android: require("@expo/material-symbols/refresh.xml"),
    web: "refresh-cw",
  }),
  stop: Icon.select({
    ios: "stop.fill",
    android: require("@expo/material-symbols/stop.xml"),
    web: "square",
  }),
  scanList: Icon.select({
    ios: "sparkle.magnifyingglass",
    android: require("@expo/material-symbols/travel_explore.xml"),
    web: "scan-search",
  }),
  update: Icon.select({
    ios: "arrow.clockwise",
    android: require("@expo/material-symbols/sync.xml"),
    web: "refresh-cw",
  }),
  download: Icon.select({
    ios: "arrow.down",
    android: require("@expo/material-symbols/download.xml"),
    web: "download",
  }),
  share: Icon.select({
    ios: "square.and.arrow.up",
    android: require("@expo/material-symbols/share.xml"),
    web: "share",
  }),
  reply: Icon.select({
    ios: "arrowshape.turn.up.left",
    android: require("@expo/material-symbols/reply.xml"),
    web: "reply",
  }),
  send: Icon.select({
    ios: "arrow.up",
    android: require("@expo/material-symbols/send.xml"),
    web: "send-horizontal",
  }),
  spoiler: Icon.select({
    ios: "eye.slash",
    android: require("@expo/material-symbols/visibility_off.xml"),
    web: "eye-off",
  }),
  subscribe: Icon.select({
    ios: "bell",
    android: require("@expo/material-symbols/notifications.xml"),
    web: "bell",
  }),
  subscribed: Icon.select({
    ios: "bell.fill",
    android: require("@expo/material-symbols/notifications_active.xml"),
    web: "bell-ring",
  }),
  lock: Icon.select({
    ios: "lock.fill",
    android: require("@expo/material-symbols/lock.xml"),
    web: "lock",
  }),
  thumbUp: Icon.select({
    ios: "hand.thumbsup",
    android: require("@expo/material-symbols/thumb_up.xml"),
    web: "thumbs-up",
  }),
  openExternal: Icon.select({
    ios: "arrow.up.forward.square",
    android: require("@expo/material-symbols/open_in_new.xml"),
    web: "external-link",
  }),
  move: Icon.select({
    ios: "arrow.left.arrow.right",
    android: require("@expo/material-symbols/swap_horiz.xml"),
    web: "arrow-right-left",
  }),
  moveUp: Icon.select({
    ios: "arrow.up",
    android: require("@expo/material-symbols/arrow_upward.xml"),
    web: "arrow-up",
  }),
  moveDown: Icon.select({
    ios: "arrow.down",
    android: require("@expo/material-symbols/arrow_downward.xml"),
    web: "arrow-down",
  }),
  moveToTop: Icon.select({
    ios: "arrow.up.to.line",
    android: require("@expo/material-symbols/vertical_align_top.xml"),
    web: "arrow-up-to-line",
  }),
  website: Icon.select({
    ios: "globe",
    android: require("@expo/material-symbols/language.xml"),
    web: "globe",
  }),
  country: Icon.select({
    ios: "globe",
    android: require("@expo/material-symbols/globe.xml"),
    web: "globe",
  }),
  more: Icon.select({
    ios: "ellipsis",
    android: require("@expo/material-symbols/more_vert.xml"),
    web: "ellipsis-vertical",
  }),
  copy: Icon.select({
    ios: "doc.on.doc",
    android: require("@expo/material-symbols/content_copy.xml"),
    web: "copy",
  }),
  trash: Icon.select({
    ios: "trash",
    android: require("@expo/material-symbols/delete.xml"),
    web: "trash-2",
  }),
  search: Icon.select({
    ios: "magnifyingglass",
    android: require("@expo/material-symbols/search.xml"),
    web: "search",
  }),
  history: Icon.select({
    ios: "clock.arrow.circlepath",
    android: require("@expo/material-symbols/history.xml"),
    web: "history",
  }),
  searchTitles: Icon.select({
    ios: "doc.text.magnifyingglass",
    android: require("@expo/material-symbols/find_in_page.xml"),
    web: "book-search",
  }),
  chapterOffset: Icon.select({
    ios: "number",
    android: require("@expo/material-symbols/numbers.xml"),
    web: "hash",
  }),
  searchTitlesOff: Icon.select({
    ios: "minus.magnifyingglass",
    android: require("@expo/material-symbols/search_off.xml"),
    web: "search-x",
  }),
  swap: Icon.select({
    ios: "arrow.right.arrow.left",
    android: require("@expo/material-symbols/swap_horiz.xml"),
    web: "arrow-left-right",
  }),
  filter: Icon.select({
    ios: "line.3.horizontal.decrease",
    android: require("@expo/material-symbols/filter_list.xml"),
    web: "list-filter",
  }),
  recommended: Icon.select({
    ios: "sparkles",
    android: require("@expo/material-symbols/for_you.xml"),
    web: "sparkles",
  }),
  language: Icon.select({
    ios: "globe",
    android: require("@expo/material-symbols/translate.xml"),
    web: "languages",
  }),
  select: Icon.select({
    ios: "checkmark.circle",
    android: require("@expo/material-symbols/select_check_box.xml"),
    web: "square-check-big",
  }),
  selectAll: Icon.select({
    ios: "checkmark.circle.badge.plus.fill",
    android: require("@expo/material-symbols/select_all.xml"),
    web: "check-check",
  }),
  deselectAll: Icon.select({
    ios: "circle.badge.minus",
    android: require("@expo/material-symbols/deselect.xml"),
    web: "square-dashed",
  }),
  invertSelection: Icon.select({
    ios: "circle.dotted.and.circle",
    android: require("@expo/material-symbols/flip.xml"),
    web: "squares-subtract",
  }),
  minus: Icon.select({
    ios: "minus",
    android: require("@expo/material-symbols/remove.xml"),
    web: "minus",
  }),
  deselect: Icon.select({
    ios: "xmark.square",
    android: require("@expo/material-symbols/deselect.xml"),
    web: "mouse-pointer-2-off",
  }),
  exclude: Icon.select({
    ios: "eye.slash",
    android: require("@expo/material-symbols/visibility_off.xml"),
    web: "eye-off",
  }),
  undo: Icon.select({
    ios: "arrow.uturn.backward",
    android: require("@expo/material-symbols/undo.xml"),
    web: "undo-2",
  }),
  close: Icon.select({
    ios: "xmark",
    android: require("@expo/material-symbols/close.xml"),
    web: "x",
  }),
  closeCircle: Icon.select({
    ios: "xmark.circle",
    android: require("@expo/material-symbols/cancel.xml"),
    web: "circle-x",
  }),

  // Navigation
  back: Icon.select({
    ios: "chevron.left",
    android: require("@expo/material-symbols/arrow_back.xml"),
    web: "chevron-left",
  }),
  chevronRight: Icon.select({
    ios: "chevron.right",
    android: require("@expo/material-symbols/chevron_right.xml"),
    web: "chevron-right",
  }),
  chevronDown: Icon.select({
    ios: "chevron.down",
    android: require("@expo/material-symbols/arrow_drop_down.xml"),
    web: "chevron-down",
  }),
  /** A closed group that opens below. */
  expand: Icon.select({
    ios: "chevron.down",
    android: require("@expo/material-symbols/keyboard_arrow_down.xml"),
    web: "chevron-down",
  }),
  collapse: Icon.select({
    ios: "chevron.up",
    android: require("@expo/material-symbols/keyboard_arrow_up.xml"),
    web: "chevron-up",
  }),

  inbox: Icon.select({
    ios: "tray.full",
    android: require("@expo/material-symbols/inbox.xml"),
    web: "inbox",
  }),
  extension: Icon.select({
    ios: "puzzlepiece.extension",
    android: require("@expo/material-symbols/extension.xml"),
    web: "puzzle",
  }),
  repos: Icon.select({
    ios: "shippingbox",
    android: require("@expo/material-symbols/package_2.xml"),
    web: "package",
  }),

  // State
  imageOff: Icon.select({
    ios: "photo.badge.exclamationmark",
    android: require("@expo/material-symbols/hide_image.xml"),
    web: "image-off",
  }),
  check: Icon.select({
    ios: "checkmark",
    android: require("@expo/material-symbols/check.xml"),
    web: "check",
  }),
  read: Icon.select({
    ios: "checkmark",
    android: require("@expo/material-symbols/done_all.xml"),
    web: "check-check",
  }),
  // Finished and Completed: a check read as select mode's mark on a cover.
  finished: Icon.select({
    ios: "flag.checkered",
    android: require("@expo/material-symbols/sports_score.xml"),
    web: "flag",
  }),
  checkCircle: Icon.select({
    ios: "checkmark.circle",
    android: require("@expo/material-symbols/check_circle.xml"),
    web: "circle-check",
  }),
  downloadCircle: Icon.select({
    ios: "arrow.down.circle",
    android: require("@expo/material-symbols/arrow_circle_down.xml"),
    web: "circle-arrow-down",
  }),
  pauseCircle: Icon.select({
    ios: "pause.circle",
    android: require("@expo/material-symbols/pause_circle.xml"),
    web: "circle-pause",
  }),
  repeat: Icon.select({
    ios: "arrow.counterclockwise",
    android: require("@expo/material-symbols/replay.xml"),
    web: "rotate-ccw",
  }),
  bookmark: Icon.select({
    ios: "bookmark",
    android: require("@expo/material-symbols/bookmark.xml"),
    web: "bookmark",
  }),
  play: Icon.select({
    ios: "play.fill",
    android: require("@expo/material-symbols/play_arrow.xml"),
    web: "play",
  }),
  pause: Icon.select({
    ios: "pause.fill",
    android: require("@expo/material-symbols/pause.xml"),
    web: "pause",
  }),
  hourglass: Icon.select({
    ios: "hourglass",
    android: require("@expo/material-symbols/hourglass.xml"),
    web: "hourglass",
  }),
  downloaded: Icon.select({
    ios: "arrow.down.circle.fill",
    android: require("@expo/material-symbols/download_done.xml"),
    web: "check-line",
  }),
  cloud: Icon.select({
    ios: "icloud",
    android: require("@expo/material-symbols/cloud.xml"),
    web: "cloud",
  }),
  offline: Icon.select({
    ios: "icloud.slash",
    android: require("@expo/material-symbols/cloud_off.xml"),
    web: "cloud-off",
  }),
  cloudSync: Icon.select({
    ios: "arrow.triangle.2.circlepath.icloud",
    android: require("@expo/material-symbols/cloud_sync.xml"),
    web: "cloud-sync",
  }),
  uploading: Icon.select({
    ios: "icloud.and.arrow.up",
    android: require("@expo/material-symbols/cloud_upload.xml"),
    web: "cloud-upload",
  }),

  info: Icon.select({
    ios: "info.circle",
    android: require("@expo/material-symbols/info.xml"),
    web: "info",
  }),
  warning: Icon.select({
    ios: "exclamationmark.triangle",
    android: require("@expo/material-symbols/warning.xml"),
    web: "triangle-alert",
  }),
  error: Icon.select({
    ios: "exclamationmark.circle",
    android: require("@expo/material-symbols/error.xml"),
    web: "circle-alert",
  }),

  // Metadata
  streak: Icon.select({
    ios: "flame.fill",
    android: require("@expo/material-symbols/local_fire_department.xml"),
    web: "flame",
  }),
  stats: Icon.select({
    ios: "chart.bar.fill",
    android: require("@expo/material-symbols/bar_chart.xml"),
    web: "chart-no-axes-column",
  }),
  cover: Icon.select({
    ios: "book",
    android: require("@expo/material-symbols/book.xml"),
    web: "book-open",
  }),
  person: Icon.select({
    ios: "person",
    android: require("@expo/material-symbols/person.xml"),
    web: "user",
  }),
  calendar: Icon.select({
    ios: "calendar",
    android: require("@expo/material-symbols/calendar_today.xml"),
    web: "calendar",
  }),
  star: Icon.select({
    ios: "star",
    android: require("@expo/material-symbols/star.xml"),
    web: "star",
  }),
  topRated: Icon.select({
    ios: "trophy",
    android: require("@expo/material-symbols/trophy.xml"),
    web: "trophy",
  }),
  popular: Icon.select({
    ios: "heart",
    android: require("@expo/material-symbols/favorite.xml"),
    web: "heart",
  }),
  tag: Icon.select({
    ios: "tag",
    android: require("@expo/material-symbols/sell.xml"),
    web: "tag",
  }),

  // View
  list: Icon.select({
    ios: "list.bullet",
    android: require("@expo/material-symbols/list.xml"),
    web: "list",
  }),
  listEdit: Icon.select({
    ios: "list.bullet.rectangle",
    android: require("@expo/material-symbols/edit_note.xml"),
    web: "list-plus",
  }),
  customList: Icon.select({
    ios: "list.star",
    android: require("@expo/material-symbols/list_alt.xml"),
    web: "list-todo",
  }),
  grid: Icon.select({
    ios: "square.grid.2x2",
    android: require("@expo/material-symbols/grid_view.xml"),
    web: "layout-grid",
  }),
  themeSystem: Icon.select({
    ios: "circle.lefthalf.filled",
    android: require("@expo/material-symbols/brightness_4.xml"),
    web: "sun-moon",
  }),
  themeLight: Icon.select({
    ios: "sun.max",
    android: require("@expo/material-symbols/light_mode.xml"),
    web: "sun",
  }),
  themeDark: Icon.select({
    ios: "moon",
    android: require("@expo/material-symbols/dark_mode.xml"),
    web: "moon",
  }),

  // Sync
  folder: Icon.select({
    ios: "folder",
    android: require("@expo/material-symbols/folder.xml"),
    web: "folder",
  }),
  palette: Icon.select({
    ios: "paintpalette",
    android: require("@expo/material-symbols/palette.xml"),
    web: "palette",
  }),
  home: Icon.select({
    ios: "house",
    android: require("@expo/material-symbols/home.xml"),
    web: "house",
  }),

  // Devices
  device: Icon.select({
    ios: "macbook.and.iphone",
    android: require("@expo/material-symbols/devices.xml"),
    web: "monitor-smartphone",
  }),
  devicePhone: Icon.select({
    ios: "iphone",
    android: require("@expo/material-symbols/mobile.xml"),
    web: "smartphone",
  }),
  deviceTablet: Icon.select({
    ios: "ipad",
    android: require("@expo/material-symbols/tablet.xml"),
    web: "tablet",
  }),
  deviceComputer: Icon.select({
    ios: "laptopcomputer",
    android: require("@expo/material-symbols/computer.xml"),
    web: "laptop",
  }),
  deviceBrowser: Icon.select({
    ios: "globe",
    android: require("@expo/material-symbols/globe.xml"),
    web: "globe",
  }),
};
