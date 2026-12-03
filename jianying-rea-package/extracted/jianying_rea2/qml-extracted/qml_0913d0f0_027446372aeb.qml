himport QtQml
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Shapes
import QtQuick.Window
import Qt.labs.platform
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import VideoShare

QUIShapeRectangle {
    property var viewModel: TikTokAdsManagerShareViewModel{}

    height: 36
    radius: 6
    borderWidth: 1
    borderColor: ttamBtnMouseArea.containsMouse ? Qt.rgba(255, 255, 255, 0.09) : Qt.rgba(255, 255, 255, 0.08)
    borderStyle: Qt.DashLine
    dashOffset: 0
    dashPattern: [1,3]
    color: ttamBtnMouseArea.containsMouse ? Qt.rgba(255, 255, 255, 0.09) : Qt.rgba(255, 255, 255, 0.08)

    Image {
        id: ttamIcon
        width: 16
        height: 16
        anchors.left: parent.left
        anchors.leftMargin: 12
        anchors.verticalCenter: parent.verticalCenter
        source: "qrc:/VideoShare/resources/cc/TTAM.png"
    }
    Text {
        text: i18n.tr("share_to_ttam_pc")
        font: LVFont.ButtonSemibold11
        color: LVColor.White0_Text_Primary
        anchors.left: ttamIcon.right
        anchors.leftMargin: 4
        anchors.verticalCenter: parent.verticalCenter
    }
    LVSVGImage {
        width: 16
        height: 16
        anchors.right: parent.right
        anchors.rightMargin: 10
        anchors.verticalCenter: parent.verticalCenter
        source: "qrc:/VideoShare/resources/cc/open_arrow.svg"
    }
    MouseArea {
        id: ttamBtnMouseArea
        hoverEnabled: true
        anchors.fill: parent
        onClicked: {
            viewModel.openUploadWebsite();
        }
    }
}