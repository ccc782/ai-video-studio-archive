(import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Window
import Qt5Compat.GraphicalEffects
import FusionUI
import TimeLine

import GeneralBiz
import VECreator
import PopupWndMgr
LVModalDialog {
    id: root

    color: LVColor.Black4
    deleteOnClose: true
    fixedHeight: 232    //TODO, HUG
    fixedWidth: 192
    modality: Qt.ApplicationModal
    movable: false
    resizable: false
    showCloseBtn: false
    showMinBtn: false
    interceptClose: false
    title: i18n.tr("pc_clipper_entry")
}