#import QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import MaterialPanel
import FunctionPanel
import VECreator

import GeneralBizUI
Item {
    id: root
    property var itemModel
    property var animMetaData

    property bool allowDeletions: itemModel ? itemModel.allowDeletions : false
    property bool itemModelEnabled: itemModel ? itemModel.enable : false
    property bool extraEnableControl: true

    signal didDelete()

    visible: itemModelEnabled && extraEnableControl

    MouseArea {
        anchors.fill: parent
        hoverEnabled: true
        acceptedButtons: Qt.RightButton
        onClicked: {
            if ((mouse.button === Qt.RightButton) && (root.allowDeletions)) {
                contextMenu.popup()
            }
        }
    }

    LVMenu {
        id: contextMenu
        LVMenuItem {
            text: i18n.tr("delete_pc")
            onTriggered: {
                root.didDelete()
            }
        }
    }
}
