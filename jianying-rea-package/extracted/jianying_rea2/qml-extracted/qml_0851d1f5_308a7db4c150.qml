(import QtQuick
import GeneralBiz
import FusionUI
import HomeScene
import MaterialPanel
import VECreator

LVCollectionItemView {
    id: root

    color: LVColor.Clear
    highlightColor: LVColor.Clear
    width: 86
    height: 86

    property UploadingPresetViewModel itemViewModel: null
    property bool isLoading: itemViewModel?.isLoading ?? true

    Rectangle {
        id: background
        color: LVColor.Black0
        radius: 8
        height: parent.height
        width: parent.width
    }

    MouseArea {
        id: mouseArea
        hoverEnabled: true
        anchors.fill: parent
        onClicked: {
            if (root.isLoading) {
                itemViewModel.cancel()
                // 取消后，刷新mouseArea.containsMouse的状态
                hoverEnabled = false;
                hoverEnabled = true;
            }
        }
    }

    Item {
        id: centerRect
        anchors.centerIn: background
        visible: !cancelText.visible
        width: loadBkRect.width + 4 + tip.width
        height: 20
        Rectangle{
            id: loadBkRect
            anchors{
                left: centerRect.left
                verticalCenter: centerRect.verticalCenter
            }
            width:18
            height:18
            radius: 9
            color: root.isLoading ? LVColor.Alpha50B : LVColor.Red0
            Image {
                id: loading_image
                source: root.isLoading ? "qrc:/MaterialPanel/resource/Base/loading.svg" : "qrc:/MaterialPanel/resource/Base/retry.svg"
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
            id: tip
            text: root.isLoading ? i18n.tr("uploading_p_c") : ("<a href=\"#\">" + i18n.tr("retry_new") + "</a>")
            color: LVColor.Grey5
            font: LVFont.OverlineRegular10
            linkColor: LVColor.Cyan2
            onLinkActivated: {
                itemViewModel.retry()
            }
            anchors {
                left: loadBkRect.right
                leftMargin: 4
                verticalCenter: centerRect.verticalCenter
            }
        }
    }

    Text {
        id: cancelText
        text: i18n.tr("click_to_cancel_upload_pc")
        color: LVColor.Grey5
        font: LVFont.OverlineRegular10
        anchors.centerIn: background
        visible: mouseArea.containsMouse && root.isLoading
    }

    Text {
        id: title
        text: itemViewModel?.name ?? ""
        anchors {
            top: background.bottom
            topMargin: 4
            left: parent.left
            leftMargin: 4
            right: parent.right
            rightMargin: 4
        }
        elide: Text.ElideMiddle
        color: LVColor.Grey1
        font: LVFont.ButtonRegular11
    }
}
