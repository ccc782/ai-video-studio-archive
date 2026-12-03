import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Window
import Qt5Compat.GraphicalEffects
import FusionUI
import TimeLine

import GeneralBiz
import VECreator
LVModalDialog {
    property string loadingText: ""

    id: contentCol
    //spacing: 16
    width: parent.width
    height: parent.height
    modality: Qt.NonModal
    color: "transparent"
    closeOnEsc: false
    closeOnCtrlW: false
    //这个弹窗不需要将 父窗口置黑
    makeParentWindowDark: false
    //y: 24
    Rectangle {
        id: bg
        anchors.fill: parent
        color: LVColor.Black00
        opacity: 0.2
    }
    Item {
        id: loadingLogo
        anchors.horizontalCenter: parent.horizontalCenter
        anchors.verticalCenter: parent.verticalCenter
        height: 64
        width: 64

        AnimatedImage {
            anchors.centerIn: parent
            asynchronous: true
            cache: true
            height: CAPCUT ? 64 : 32
            playing: visible
            smooth: true
            source: LVColor.Enable_New_Color_Table ? "qrc:/FusionUI/res/window/new_color_table_globalLoading.gif" : LVResouce.LoadingDialogIcon
            width: CAPCUT ? 64 : 44
            sourceSize: Qt.size(width, height)
        }
    }
    Text {
        Accessible.name: "loadingText: " + contentCol.loadingText
        color: LVColor.Text_Tertiary
        font: LVFont.H5Headline16
        horizontalAlignment: Text.AlignHCenter
        text: contentCol.loadingText
        visible: text.length > 0
        wrapMode: Text.Wrap

        anchors {
            left: parent.left
            leftMargin: 12
            right: parent.right
            rightMargin: 12
            top: loadingLogo.bottom
        }
    }
}