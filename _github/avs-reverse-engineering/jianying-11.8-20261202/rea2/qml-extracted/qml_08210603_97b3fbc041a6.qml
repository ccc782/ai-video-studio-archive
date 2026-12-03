cimport QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import MaterialPanel
import VECreator
import GeneralBizUI

QUIButton {
    id: root

    property var menuItems: []
    property alias buttonIcon: btnIcon.source
    property bool showTextOnBtn: false
    property bool isNewUI: true
    property bool openColorMode: true
    property string buttonText: ""
    property bool showBlueDot: false
    property alias hoveredMenuItem: contextMenu.hoveredItemData
    signal menuItemClicked(string itemId, var itemData)
    signal menuItemHovered(var itemData, bool hovered)
    signal buttonClicked()

    function getContextMenuGlobalRect() {
        if (!contextMenu.visible || !contextMenu.parent || !contextMenu.parent.mapToGlobal) {
            return Qt.rect(0, 0, 0, 0)
        }

        let globalPoint = contextMenu.parent.mapToGlobal(Qt.point(contextMenu.x, contextMenu.y))
        let menuWidth = contextMenu.width > 0 ? contextMenu.width : contextMenu.implicitWidth
        let menuHeight = contextMenu.height > 0 ? contextMenu.height : contextMenu.implicitHeight
        return Qt.rect(globalPoint.x, globalPoint.y, menuWidth, menuHeight)
    }

    radius: 4

    defaultColor: hovered ? "#14FFFFFF" : LVColor.Clear
    cursorShape: Qt.PointingHandCursor
    Item {
        anchors.centerIn: parent
        anchors{leftMargin: 2;rightMargin: 2;topMargin: 2;bottomMargin: 2}

        Image {
            id: btnIcon
            width: visible ? 24 : 0
            height: 24
            anchors.centerIn: parent
            sourceSize: Qt.size(width, height)
            asynchronous: false
            visible: source.toString().length > 0
        }
    }

    Image {
        id: blueDot
        visible: root.showBlueDot
        source: "qrc:/GeneralBizUI/resources/controls/tab_control/blueDot.svg"
        sourceSize: Qt.size(6, 6)
        width: 6
        height: 6
        anchors.top: parent.top
        anchors.topMargin: 2
        anchors.right: parent.right
        anchors.rightMargin: 2
    }

    Item {
        anchors {
            top: parent.bottom
            topMargin: 5
            left: parent.left
        }

        VEMoreInfoContextMenu {
            id: contextMenu
            menuItems: root.menuItems
            closePolicy: root.hovered ? Popup.NoAutoClose : (Popup.CloseOnEscape | Popup.CloseOnPressOutside)
            onMenuItemClicked: (itemId, itemData) => {
                root.menuItemClicked(itemId, itemData);
                contextMenu.close();
            }
            onMenuItemHovered: (itemData, hovered) => {
                root.menuItemHovered(itemData, hovered)
            }
            onClosed: {
                root.menuItemHovered(null, false)
            }
        }
    }

    MouseArea {
        property bool bPressed: false
        property bool bHovered: false
        id: buttonMouseArea
        anchors.fill: parent
        hoverEnabled: true
        
        onPressed: {
            bPressed = true
        }

        onReleased: {
            bPressed = false
        }
        onEntered: {
            bHovered = true
        }
        onExited: {
            bHovered = false
        }
        onClicked: {
            if(!contextMenu.visible) {
                let menuWidth = contextMenu.width > 0 ? contextMenu.width : contextMenu.implicitWidth
                contextMenu.popup(root.width - menuWidth, 5)
                root.buttonClicked()
            } else {
                contextMenu.close()
            }
        }
    }
}
