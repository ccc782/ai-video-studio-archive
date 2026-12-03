import QtQuick
import QtQuick.Layouts
import QtQuick.Controls
import QtQuick.Shapes
import Qt.labs.platform
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import HomeScene
import VECreator
import MaterialPanel
import Player

LVModalDialog {
    id: root
    fixedHeight: 501
    fixedWidth: 338
    property string enterFrom
    property TrackingReportHelper trackingReportHelper: TrackingReportHelper{}
    property bool isImportPage: false
    property bool tryClicked: false

    onClosing: {
        let action = "close"
        if (tryClicked) {
            action = "try"
        }

        trackingReportHelper.invokeReport(
                        "ai_translation_guide_pop_up",
                        "{\"action\":\""
                        + action + "\"}")
    }

    signal sigShortsTutorialTry()

    Text{
        id: title
        text: i18n.tr("pc_translate_video_audio")
        color: LVColor.White00
        height: 24
        font.pixelSize: 20
        font.weight: 700
        verticalAlignment: Text.verticalAlignment
        anchors.top: parent.top
        anchors.topMargin: 16
        anchors.horizontalCenter: parent.horizontalCenter
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.rightMargin: 48
        anchors.leftMargin: 48
        wrapMode: Text.WordWrap
        horizontalAlignment: Text.AlignHCenter
    }

    Text{
        id: subTitle
        text: i18n.tr("pc_translate_import")
        verticalAlignment: Text.verticalAlignment
        height: 51
        font.pixelSize: 12
        font.weight: 500
        color: LVColor.Grey2
        anchors.top: title.bottom
        anchors.topMargin: 8
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.rightMargin: 24
        anchors.leftMargin: 24
        horizontalAlignment: Text.AlignHCenter
        wrapMode: Text.WordWrap
    }
    Rectangle{
        id: content
        anchors.top: subTitle.bottom
        anchors.topMargin: 16
        anchors.horizontalCenter: parent.horizontalCenter
        width: parent.width
        height: 329
        color: LVColor.Fill_TransParency_Block
        property int playStatus: 0
        AnimatedImage {
            id: imageLoading
            width: 20
            height: 11
            asynchronous: true
            playing: visible
            smooth: true
            anchors.centerIn: parent
            source: {
                return "qrc:/AIShorts/resources/loading.gif"
            }
        }
        Image {
            id: imageShow
            anchors.fill: parent
            source: "qrc:/AiTranslate/resources/guideImage.webp"
            visible: false
            onStatusChanged: {
                if (status === Image.Ready) {
                    imageLoading.visible = false
                    imageShow.visible = true
                }
            }
        }
    }

    QUIButton{
        id: button
        textLeftMargin: 19
        textRightMargin: 19
        textTopMargin: 4
        textBottomMargin: 4
        title: i18n.tr("pc_translate_try")
        color: LVColor.White0
        textDefaultColor: LVColor.Black0
        font: LVFont.ButtonSemibold11
        radius: 4
        anchors.bottom: parent.bottom
        anchors.bottomMargin: 16
        anchors.horizontalCenter: parent.horizontalCenter
        onClicked:{
            root.visible = false
            root.tryClicked = true
            root.close()
        }
    }
}
