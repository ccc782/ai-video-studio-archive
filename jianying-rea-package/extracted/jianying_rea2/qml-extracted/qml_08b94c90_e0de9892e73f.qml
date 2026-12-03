6import QtQuick
import FusionUI
import HomeScene
import MaterialPanel
import FunctionPanel
import VECreator

Item {
    id: root

    width: 62
    height: 62

    // property UploadingItemViewModel itemViewModel: null
    property SmartRelightUploadingItemViewModel itemViewModel: null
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
                // pm不想要取消上传
                // itemViewModel.cancel()
                // // 取消后，刷新mouseArea.containsMouse的状态
                // hoverEnabled = false;
                // hoverEnabled = true;
            } else {
                // 失败后, 重试
                itemViewModel.retry()
            }
        }
    }

    Item {
        id: centerRect
        anchors.centerIn: background
        visible: true
        width: loadBkRect.width/* + (tip.visible? 4 + tip.width: 0)*/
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
            color: root.isLoading ? LVColor.Alpha50B_Black_05 : LVColor.State_Negative_Pressed
            Image {
                id: loading_image
                source: root.isLoading ? "qrc:/MaterialPanel/resource/Base/loading.svg" : "qrc:/FunctionPanel/resources/retry.svg"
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
            text: "" //产品要求loading和重试的文案都取消
            color: LVColor.Text_Primary
            font: LVFont.OverlineRegular10
            linkColor: LVColor.Brand_Primary_Default
            visible: !root.isLoading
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

    // pm不想要取消上传
    // Text {
    //     id: cancelText
    //     text: i18n.tr("click_to_cancel_upload_pc")
    //     color: LVColor.Text_Primary
    //     font: LVFont.OverlineRegular10
    //     anchors.centerIn: background
    //     visible: mouseArea.containsMouse && root.isLoading
    // }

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
        color: LVColor.Text_Tertiary
        font: LVFont.ButtonRegular11
    }
}
