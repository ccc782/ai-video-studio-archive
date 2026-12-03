import QtQuick 2.15
import QtQuick.Window 2.15
import QtQuick.Controls 2.5
import Qt5Compat.GraphicalEffects
import FunctionPanel
 1.0
import GeneralBiz 1.0
// import FunctionPanel.Private 1.0
import PersonalPage
import VECreator
import FusionUI

Window {
    id: root
    flags: vePlatform.isOSX() ? (Qt.WindowStaysOnTopHint | Qt.FramelessWindowHint | Qt.Popup) :( Qt.WindowStaysOnTopHint | Qt.FramelessWindowHint)
    color: "transparent"
    width: contentItemWidth + backgroundLeftMargin + contentItemMargin + backgroundRightMargin + contentItemMargin
    height: colorPropertyPanel.height + shadowWidth//isGradientSub ? grid.y + grid.height + shadowWidth * 2 : grid.y + grid.height + shadowWidth + 30
    x: 0
    y: 0

    // // 颜色实时变化的值
    signal colorValueChanged() 
    // // 鼠标 release 后发送的事件
    signal colorAccepted()

    readonly property int radius: 4
    readonly property real shadowWidth: 25
    readonly property color shadowColor: LVColor.Alpha50B
    readonly property color backgroundColor: LVColor.Black0
    readonly property color borderColor: backgroundColor

    readonly property real contentItemWidth: 250
    readonly property real contentItemMargin: 3
    readonly property real backgroundLeftMargin: root.shadowWidth
    readonly property real backgroundRightMargin: root.shadowWidth
    readonly property real backgroundTopMargin: 1.5
    readonly property real backgroundBottomMargin: 2 * root.shadowWidth
    property color selectColor: Qt.color("black")
    property bool isBanClose: false
    property bool hasShow: false
    

    function popup(parentItem) {
        var xy = parentItem.mapToGlobal(0, 0)
        root.x = xy.x - root.width + shadowWidth * 2
        root.y = xy.y + 20

        if (root.visible) {
            root.close()
        } else {
            root.show()
            root.raise()
            colorPropertyPanel.refreshUI(selectColor)
            root.hasShow = true
        }
    }

    Rectangle {
        id: background
        anchors.fill: parent
        anchors.bottomMargin: backgroundBottomMargin
        anchors.leftMargin: backgroundLeftMargin
        anchors.rightMargin: backgroundRightMargin
        radius: root.radius
        color: LVColor.Clear

        Rectangle {
            anchors.fill: parent
            radius: root.radius
            color: root.backgroundColor
            layer.enabled: true
            layer.effect: DropShadow {
                transparentBorder: true
                horizontalOffset: 0
                verticalOffset: root.shadowWidth
                radius: root.shadowWidth
                antialiasing:true
                color: root.shadowColor
            }
        }
    }
    ColorPropertyPanel{
        id:colorPropertyPanel
        anchors.top: background.top
        anchors.left: background.left
        anchors.right: background.right
        width:background.width

        onColorValueChanged: {
            root.selectColor = colorPropertyPanel.selectColor
            root.colorValueChanged()
        }

        onColorAccepted: {
            root.selectColor = colorPropertyPanel.selectColor
            root.colorAccepted()
        }
    }

    Connections {
        target: appContext

        function onFocusInMainWindow(focusWindow) {
            if (focusWindow && focusWindow !== root && root.hasShow && !vePlatform.isOSX()) {
                root.hasShow = false
                root.close()
            }
        }
    }
}