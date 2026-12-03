&import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import Debug
import FusionUI
import HomeScene

import VECreator
LVModalDialog {
    id: root
    fixedWidth: 352
    fixedHeight: 274
    flags: vePlatform.isOSX() ? (Qt.FramelessWindowHint | Qt.Tool | Qt.WindowDoesNotAcceptFocus) : (Qt.FramelessWindowHint | Qt.Tool)
    color: "transparent"
    
    Rectangle {
        id: content
        anchors.fill: parent
        radius: 8
        color: LVColor.Black1

        Item {
            id: item
            anchors.fill: parent
            anchors.margins: 16

            Text {
                id: mainText
                text: i18n.tr("planar_tracking_empty_title")
                color: LVColor.White0_Text_Primary
                font: LVFont.H5Headline16
                lineHeightMode: Text.FixedHeight
                lineHeight: 16
                verticalAlignment: Text.AlignVCenter
                anchors.left: parent.left
                anchors.top: parent.top
                width: parent.width
            }

            Text {
                id: descText
                text: i18n.tr("planar_tracking_empty_text")
                color: LVColor.Grey3_Text_Tertiary
                font: LVFont.ButtonRegular11
                verticalAlignment: Text.AlignVCenter
                anchors.left: parent.left
                anchors.top: mainText.bottom
                anchors.topMargin: 8
                width: parent.width
                wrapMode: Text.WordWrap
            }

            Image {
                id: leftImage
                width: 320
                height: 120
                anchors{
                    top: descText.bottom
                    topMargin: 12
                    left: parent.left
                }
                source: "qrc:/FunctionPanel/resources/Tracker/surfaceTrackerError.png"
                sourceSize: Qt.size(3*width, 3*height)
                smooth: false
                asynchronous: true
            }

            QUIButton {
                id: cancel
                height: 24
                anchors {
                    bottom: parent.bottom
                    right: parent.right
                }
                radius: 4

                title: i18n.tr("planar_tracking_empty_button")
                titleFont: LVFont.ButtonSemibold11
                width: implicitWidth

                textLeftMargin: 16
                textRightMargin: 16
                textTopMargin: 3
                textBottomMargin: 3

                color: LVColor.Indigo0
                defaultColor: LVColor.Brand_Primary_Default

                onClicked: {
                    root.realClose();
                }
            }
        }
    }
}
