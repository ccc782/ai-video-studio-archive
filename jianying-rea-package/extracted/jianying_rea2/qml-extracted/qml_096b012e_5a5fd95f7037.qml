&import QtQuick
import FusionUI
import MaterialPanel

import VECreator
import HomeScene
// 正在加载中...  的动画
QUIShapeRectangle {
    id: root
    anchors.fill: parent
    property string loadingText: i18n.tr("resource_loading...")
    property string failLoadingText: i18n.tr("pc_network_anomaly")
    property bool darkColorMode: HomePageViewModel.isVideoTab || HomePageViewModel.webColorMode == 0
    property url loadingIconSource: darkColorMode ? "qrc:/HomeScene/resources/new_ui/status_loading.svg" : "qrc:/HomeScene/resources/new_ui/status_loading_light.svg"
    property url loadFailedIconSource: darkColorMode ? "qrc:/HomeScene/resources/new_ui/status_error.svg" : "qrc:/HomeScene/resources/new_ui/status_error_light.svg"
    property color textColor: darkColorMode ? LVColor.Text_Primary : LVColor.Black0
    property bool isLoading: true

    signal signalRetry()
    rightBottomRadius: 8
    
    color: LVColor.Clear
    //loading面板其他位置鼠标事件不透传
    MouseArea{
        anchors.fill: parent
        hoverEnabled: true
        onClicked: {}
        onPressed: {}
        onDoubleClicked: {}
        onPositionChanged:{}
    }

    Rectangle{
        id: content
        color: LVColor.Clear
        // width: parent.width

        width: {
            let width = tip_text.implicitWidth
            if (!root.isLoading) {
                width = width + 4 + retry_btn.implicitWidth
            }
            return Math.max(width, 48)
        }
        height: tip_image.height + tip_text.height
        anchors.centerIn: parent

        Image {
            id: tip_image
            source: !root.isLoading ? loadFailedIconSource : loadingIconSource
            width: 48
            height: 48
            anchors {
                top: content.top
                horizontalCenter: content.horizontalCenter
            }
            sourceSize: Qt.size(width * 2, height * 2)
        }

        Text {
            id: tip_text
            text: !root.isLoading ? failLoadingText : loadingText
            color: textColor
            font: LVFont.OverlineRegular10
            height: implicitHeight
            linkColor: LVColor.Brand_Primary_Default
            onLinkActivated: {
                root.signalRetry()
            }
            anchors {
                top: tip_image.bottom
                topMargin: 4
                left: parent.left
            }
        }
        Text {
            id:retry_btn
            text: i18n.tr("pc_launcher_try_again")
            font: LVFont.OverlineRegular10
            color: LVColor.Brand_Primary_Default
            anchors {
                left: tip_text.right
                leftMargin: 4
                top: tip_text.top
            }
            MouseArea {
                anchors.fill: parent
                cursorShape:Qt.PointingHandCursor
                onClicked: {
                    root.signalRetry()
                }
            }
            visible: !root.isLoading
        }
    }
}
