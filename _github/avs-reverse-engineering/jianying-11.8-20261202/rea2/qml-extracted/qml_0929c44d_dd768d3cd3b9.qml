import QtQuick
import QtQuick.Layouts
import FusionUI
import HomeScene
import VECreator

LVWindow {
    id: root

    property string mainText: ""
    property string confirmBtnText: "查看文件"
    property string colorModeSvgProvider: "image://modecolor/"

    signal confirmBtnClicked()
    signal cancelBtnClicked()

    deleteOnClose: true
    modality: Qt.NonModal
    fixedWidth: 360
    fixedHeight: 146
    resizable: false
    movable: true
    showMinBtn: false
    showMaxBtn: false
    showCloseBtn: true
    title: "剪映"
    defaultColor: LVColor.Fill_Background_Level4

    onCloseBtnClicked: {
        if (!root.confirmedClose) {
            root.confirmedClose = true
            cancelBtnClicked()
        }
    }
    property bool confirmedClose: false
    onClosing: {
        if (!root.confirmedClose) {
            cancelBtnClicked()
        }
        // 窗口未必析构，所以需要还原为false
        root.confirmedClose = false
    }

    LVWindow.TitleBar {
        id: titleBar
        z: 2
        width: parent.width
        height: 36
        hideTitleText: true
        separatorLineColor: LVColor.Clear

        Rectangle {
            id: slogo
            color: LVColor.Clear
            width: 48
            height: 32
            visible: !vePlatform.isOSX()
            anchors.left: parent.left
            anchors.leftMargin: 16
            anchors.verticalCenter: parent.verticalCenter

            Image {
                id: leftLogo
                anchors.fill: parent
                asynchronous: true
                smooth: false
                fillMode: Image.PreserveAspectFit
                source: "image://modecolor/qrc:/HomeScene/resources/homepage_logo.svg"
                sourceSize: Qt.size(width, height)
            }
        }

    }

    Rectangle {
        z: 0
        anchors.fill: parent
        color: LVColor.Fill_Background_Level4
        radius: 8
        border.width: 1
        border.color: LVColor.White0A
    }

    Rectangle {
        z: 1
        anchors.top: titleBar.bottom
        anchors.topMargin: 10
        anchors.left: parent.left
        anchors.leftMargin: 16
        anchors.right: parent.right
        anchors.rightMargin: 16
        height: 1
        radius: 0.5
        color: "#22FFFFFF"
    }

    ColumnLayout {
        z: 1
        anchors.top: titleBar.bottom
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.bottom: parent.bottom
        anchors.leftMargin: 16
        anchors.rightMargin: 16
        anchors.topMargin: 22
        anchors.bottomMargin: 16
        spacing: 16

        Text {
            Layout.fillWidth: true
            text: root.mainText
            color: LVColor.Text_Primary
            font: LVFont.SubtitleSemibold12
            wrapMode: Text.Wrap
            maximumLineCount: 2
            elide: Text.ElideRight
        }


        RowLayout {
            Layout.fillWidth: true
            Layout.preferredHeight: 40
            Layout.topMargin: 4
            spacing: 0

            LVButton {
                id: confirmBtn
                Layout.fillWidth: true
                Layout.preferredHeight: 28
                shapeRaduis: 6
                primary: false
                text: root.confirmBtnText
                textColor: LVColor.Text_Primary
                textFont: LVFont.SubtitleSemibold12
                normalBackgroundColor: "#5A5A5A"
                hoveredBackgroundColor: "#6A6A6A"
                pressedBackgroundColor: "#525252"
                border.width: 0

                onClicked: {
                    root.confirmBtnClicked()
                }
            }
        }
    }
}