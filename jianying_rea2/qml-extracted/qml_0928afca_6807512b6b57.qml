Mimport QtQuick
import QtQuick.Layouts
import FusionUI
import VECreator

Rectangle {
    id: root

    anchors.fill: parent

    property bool isLoading: true
    property bool showStaticImage: false
    property string failLoadingText: i18n.tr("pc_failed_to_load")

    signal retryRequested()

    color: LVColor.Fill_Background_Level1

    MouseArea {
        anchors.fill: parent
        hoverEnabled: true
    }

    AnimatedImage {
        anchors.centerIn: parent
        width: 94
        height: 24
        visible: root.isLoading && !root.showStaticImage
        source: "qrc:/InfiniteCanvas/resources/hub_webview_loading.webp"
        sourceSize: Qt.size(188, 47)
        fillMode: Image.PreserveAspectFit
        playing: root.visible && root.isLoading && !root.showStaticImage
    }

    Image {
        anchors.centerIn: parent
        width: 94
        height: 24
        visible: root.isLoading && root.showStaticImage
        source: "qrc:/InfiniteCanvas/resources/hub_webview_active.png"
        sourceSize: Qt.size(188, 47)
        fillMode: Image.PreserveAspectFit
    }

    ColumnLayout {
        anchors.centerIn: parent
        width: 72
        spacing: 12
        visible: !root.isLoading

        Text {
            Layout.fillWidth: true
            Layout.preferredHeight: 18
            text: root.failLoadingText
            color: LVColor.Text_Primary
            font: LVFont.SubtitleRegular12
            horizontalAlignment: Text.AlignHCenter
            verticalAlignment: Text.AlignVCenter
        }

        LVButton {
            Layout.fillWidth: true
            Layout.preferredHeight: 30
            text: i18n.tr("pc_refresh")
            textFont: LVFont.SubtitleRegular12
            textColor: LVColor.Text_Primary
            normalBackgroundColor: LVColor.Transparency_White_012
            hoveredBackgroundColor: LVColor.Transparency_White_020
            pressedBackgroundColor: LVColor.Transparency_White_010
            shapeRaduis: 8
            onClicked: root.retryRequested()
        }
    }
}
