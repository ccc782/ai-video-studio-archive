	}import FusionUI
import MaterialPanel
import QtQuick
import FunctionPanel
import GeneralBiz
import GeneralBizUI
import QtQuick.Controls

Rectangle {
    id: root
    width: loadingIconWidth + closeIconWidth + leftMargin + rightMargin + tipsText.contentWidth + 2

    property var tips: ""
    signal exitLoading()

    readonly property int loadingIconWidth : 14
    readonly property int closeIconWidth : 20
    readonly property int leftMargin : 16
    readonly property int rightMargin : 5
    color: "#343337"
    radius: 50

    Row {
        anchors {
            top: parent.top
            bottom: parent.bottom
            left: parent.left
            right: closeBtn.left
            leftMargin: root.leftMargin
        }

        spacing: 4
        
        Image {
            id: loadingIcon
            width: loadingIconWidth
            height: 14
            anchors.verticalCenter: parent.verticalCenter
            source: "qrc:/FunctionPanel/resources/ic_loading.svg"

            NumberAnimation {
                running: loadingIcon.visible
                loops: Animation.Infinite
                target: loadingIcon
                from: 0
                to: 360
                property: "rotation"
                duration: 1000

                onRunningChanged: {
                    console.log("[track],  NumberAnimation:", running)
                }
            }
        }

        Text {
            id: tipsText
            text: root.tips
            width: contentWidth
            height: 14
            color: "#FFFFFF"
            font: LVFont.SubtitleSemibold11
            horizontalAlignment: Text.AlignLeft
            verticalAlignment: Text.AlignVCenter
            textFormat: Text.PlainText
            lineHeight: 14
            lineHeightMode: Text.FixedHeight
            anchors.verticalCenter: parent.verticalCenter
        }
    }



    Image {
        id: closeBtn
        width: closeIconWidth
        height: 20
        source: "qrc:/FunctionPanel/resources/ic_delete.svg"

        anchors {
            right: parent.right
            verticalCenter: parent.verticalCenter
            rightMargin: root.rightMargin
        }

        MouseArea {
            anchors.fill: parent
            onClicked: {
                root.exitLoading()
            }
        }
    }
}


