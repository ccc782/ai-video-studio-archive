iimport QtQuick
import FusionUI
import MaterialPanel

import VECreator
QUIShapeRectangle {
    id: root
    anchors.fill: parent
    property string loadingText: i18n.tr("resource_loading...")
    property string failLoadingText: i18n.tr("pc_network_anomaly")
    property bool isLoading: true
    property alias centerRect: centerRect
    property alias centerWidth: centerRect.width
    property alias backgroundColor: root.color
    property var faqLinkUrl : appContext.faqLinkUrl
    signal signalRetry()
    property alias loadBkRect: loadBkRect
    property bool openColorMode: false
    color: openColorMode ? LVColor.Old_Fill_Background_Level3 : LVColor.Fill_Background_Level3
    //loading面板其他位置鼠标事件不透传
    MouseArea{
        anchors.fill: parent
        hoverEnabled: true
        onClicked: {}
        onPressed: {}
        onDoubleClicked: {}
        onPositionChanged:{}
    }

    Rectangle {
        id: centerRect
        color: openColorMode ? LVColor.Old_Fill_Background_Level3 : LVColor.Black1
        width: {
            return root.parent.width - 8 * 2
        }
        height: 48
        anchors.centerIn: parent

        radius: 4
        Rectangle {
            id: loadBkRect
            anchors {
                left: centerRect.left
                leftMargin: 16
                verticalCenter: centerRect.verticalCenter
            }
            width: 18
            height: 18
            radius: 9
            color: !root.isLoading ? LVColor.State_Negative_Pressed : LVColor.Alpha50B_Black_05
            Image {
                id: loading_image
                source: "qrc:/MaterialPanel/resource/Base/retry.svg"
                width: 18
                height: 18
                anchors.centerIn: parent
                sourceSize: Qt.size(width * 2, height * 2)
                NumberAnimation {
                    id:loadingAnimation
                    running: root.visible && root.isLoading
                    loops: Animation.Infinite
                    target: loading_image
                    from: 0
                    to: 360
                    property: "rotation"
                    duration: 1000
                }
            }
        }

        Text {
            id: textTip
            text: failLoadingText + "<a href=\"retry\">" + i18n.tr(LVSystemInfo.isMobile ? "click_to_try_again_pad" : "click_to_try_again") + "</a>"
                + (CAPCUT ? "" : i18n.tr("or") +  "<a href=\"faq\">" + i18n.tr("pc_frequently_asked_questions_faq")) + "</a>"
            color: openColorMode ? LVColor.Text_Primary : LVColor.Text_Primary
            font: LVFont.OverlineRegular10
            linkColor:openColorMode ? LVColor.Main_Solid_Default : LVColor.Brand_Primary_Default
            verticalAlignment: Qt.AlignVCenter
            onLinkActivated: {
                if (link === "retry") {
                    root.signalRetry()
                } else if (link === "faq") {
                    Qt.openUrlExternally(root.faqLinkUrl)
                }
            }
            anchors {
                left: loadBkRect.right
                leftMargin: 4
                right: centerRect.right
                rightMargin: 16
                verticalCenter: centerRect.verticalCenter
            }
            wrapMode: Text.Wrap
        }
    }
}
