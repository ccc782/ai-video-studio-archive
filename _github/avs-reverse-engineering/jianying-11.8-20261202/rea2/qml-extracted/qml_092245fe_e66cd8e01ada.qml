Kimport QtQuick
import ArticleVideo
import FusionUI
import VECreator

LVModalDialog {
    id: root

    property string abortBtnText: i18n.tr("cancel")
    property bool finished: false
    property string loadingText: ""
    property int rollingTextIndex: 0
    property int loadingTextCount: 0
    property var loadingTextList: []

    signal abort

    closeOnCtrlW: false
    closeOnEsc: false
    fixedHeight: 230
    fixedWidth: 168

    onFinishedChanged: {
        if (finished) {
            close();
        }
    }

    Column {
        id: contentCol
        spacing: 16
        width: parent.width
        y: 24

        Item {
            id: loadingLogo
            anchors.horizontalCenter: parent.horizontalCenter
            height: 64
            width: 64

            AnimatedImage {
                anchors.centerIn: parent
                asynchronous: true
                cache: true
                height: 32
                playing: visible
                smooth: true
                source: LVColor.Enable_New_Color_Table ? "qrc:/FusionUI/res/window/new_color_table_globalLoading.gif" : LVResouce.LoadingDialogIcon
                width: 44
                sourceSize: Qt.size(width, height)
            }
        }
        Text {
            anchors {
                left: parent.left
                right: parent.right
            }
            color: LVColor.White00
            font: LVFont.H6Headline14
            text: root.loadingText
            wrapMode: Text.Wrap
            horizontalAlignment: Text.AlignHCenter
            Accessible.name: "loadingText: " + root.loadingText
        }
        Text {
            id: rollingText
            anchors{
                left: parent.left
                leftMargin: 16
                right: parent.right
                rightMargin: 16
            }
            height: 32
            wrapMode: Text.Wrap
            color: LVColor.Text_Tertiary
            font.pointSize: 8
            text: root.loadingTextCount ? root.loadingTextList[0] : ""
            Timer{
               interval: 1800
               repeat: true
               running: root.visible
               onTriggered: {
                   if (root.loadingTextCount) {
                       rollingTextIndex  = (rollingTextIndex + 1) % root.loadingTextCount
                       rollingText.text = root.loadingTextList[rollingTextIndex]
                   }
               }
            }
        }

        LVButton {
            anchors.horizontalCenter: parent.horizontalCenter
            text: root.abortBtnText
            visible: root.abortBtnText?.length > 0 ? true : false
            width: 136
            onClicked: {
                root.close();
                root.abort();
            }
        }
    }
}
