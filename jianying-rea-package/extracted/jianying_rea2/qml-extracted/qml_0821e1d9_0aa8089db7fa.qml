import QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import MaterialPanel
import FunctionPanel

import VECreator
import GeneralBizUI

import account_service
// 一个简单的 loading item。 一个转圈，一行文字，加一个关闭按钮
Item {
    id: loadingItem
    visible: !contentContainer.enabled
    height: 30
    width: 16 + loadingIcon.width + 4 + loadingDescription.implicitWidth + 8 + closeIcon.width + 10
    z: 100

    // 点击关闭按钮
    signal closeIconClicked()

    // loading 状态词
    property alias loadingDescriptionText: loadingDescription.text

    anchors {
        horizontalCenter: parent.horizontalCenter
    }
    // bg
    Rectangle {
        anchors.fill: parent
        color: LVColor.Black5
        radius: 50
    }
    // loading icon
    Image {
        id: loadingIcon
        source: "qrc:/MaterialPanel/resource/Base/loading.svg"
        width: 16
        height: 16
        anchors {
            left: parent.left
            leftMargin: 16
            verticalCenter: parent.verticalCenter
        }
        sourceSize: Qt.size(32, 32)

        NumberAnimation {
            target: loadingIcon
            property: "rotation"
            duration: 1000
            loops: Animation.Infinite
            from: 0
            to: 360
            running: loadingIcon.visible
        }
    }
    // description
    Text {
        id: loadingDescription
        anchors {
            left: loadingIcon.right
            leftMargin: 4
            verticalCenter: parent.verticalCenter
            right: closeIcon.left
            rightMargin: 8
        }
        font: LVFont.OverlineRegular10
        color: LVColor.White00
        wrapMode: Text.Wrap
        elide: Text.ElideRight
        maximumLineCount: 1
        verticalAlignment: Text.AlignVCenter
    }
    // close icon
    Image {
        id: closeIcon
        width: 20
        height: 20
        source: "qrc:/MaterialPanel/resource/ai_music/cross_grey1.svg"
        anchors {
            right: parent.right
            rightMargin: 10
            verticalCenter: parent.verticalCenter
        }
        smooth: true
        sourceSize: Qt.size(width * 2, height * 2)
        antialiasing: true
    }

    // 关闭
    MouseArea {
        anchors.fill: closeIcon
        hoverEnabled: false

        onPressed: {
            loadingItem.closeIconClicked()
        }
    }
}
