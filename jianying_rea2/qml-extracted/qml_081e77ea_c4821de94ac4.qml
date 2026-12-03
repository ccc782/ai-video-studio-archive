Gimport QtQml
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Qt5Compat.GraphicalEffects
import GeneralBiz
import HomeScene

import FusionUI
import VECreator
import GeneralBizUI
import PopupWndMgr
QUIShapeRectangle {
    id: root

    property var listModel
    property Component toolListDelegate
    property alias spacing: toolList.spacing
    property alias gradientWidth: gradientItem.width
    property color gradientStart: Qt.rgba(16/255, 16/255, 20/255, 0)
    property color gradientEnd: Qt.rgba(16/255, 16/255, 20/255, 0.9)
    property bool turnBtnIsRight: false

    // 横向列表展示
    VEListView {
        id: toolList
        spacing: 16
        rightMargin: 24
        model: root.listModel
        orientation: ListView.Horizontal
        layoutDirection: Qt.LeftToRight
        clip: true
        verticalScrollBarVisible: false
        interactive: false

        anchors {
            left: parent.left
            right: parent.right
            top: parent.top
            bottom: parent.bottom
        }
        delegate : toolListDelegate
    }

    // 右边的渐变区域
    Rectangle {
        id: gradientItem
        width: 24
        height: root.height
        anchors.right: root.right
        visible: turnBtn.visible && !turnBtn.isTurnLeft
        gradient: Gradient {
            orientation: Gradient.Horizontal
            GradientStop {
                position: 0.0
                color: gradientStart
            }
            GradientStop {
                position: 1.0
                color: gradientEnd
            }
        }
    }

    // 左右移动按钮
    QUIButton {
        id: turnBtn
        visible: toolList.contentWidth > toolList.width
        property bool isTurnLeft: false
        anchors {
            horizontalCenter: turnBtnIsRight ? gradientItem.right : gradientItem.left
            verticalCenter: toolList.verticalCenter
        }
        width: 24
        height: 24
        radius: width / 2
        antialiasing: true
        defaultColor: LVColor.Clear
        defaultIconSource: "qrc:/HomeScene/resources/ToolIcon/turn_button.svg"
        iconSourceSize: Qt.size(24, 24)

        RotationAnimation on rotation {
            id: turnToLeftDirection
            target: turnBtn
            running: turnBtn.isTurnLeft
            to: 180
            duration: 150
            direction: RotationAnimation.Counterclockwise
        }
        RotationAnimation on rotation {
            id: turnToRightDirection
            target: turnBtn
            running: !turnBtn.isTurnLeft
            to: 0
            duration: 150
            direction: RotationAnimation.Clockwise
        }

        onClicked: {
            if(!turnBtn.isTurnLeft) {
                toolList.contentX =  toolList.contentWidth - toolList.width + toolList.rightMargin
                turnBtn.isTurnLeft = true
            }
            else {
                toolList.contentX = 0
                turnBtn.isTurnLeft = false
            }
        }
    }
}
