9import QtQuick
import FusionUI
import MaterialPanel

import VECreator
QUIShapeRectangle {
    id: root
	// 海外版的import button是一个dummy item
    width: CAPCUT ? 0 : 188
    height: CAPCUT ? 0 : 86
	visible: !CAPCUT
    radius: 8
    color: mouseArea.containsMouse ? LVColor.White0A : LVColor.Alpha2W_White_002
    borderWidth: 1
    borderColor: LVColor.Alpha10W_White_01
    borderStyle: Qt.DashLine
    dashPattern: [1,3]
    property RefreshDataItemViewModel baseViewModel: null
    property var parentItem: null

    Item{
        id: rect
        anchors.centerIn: parent
        width:loadImage.width+detail.width+4
        Image {
            id: loadImage
            source: "qrc:/MaterialPanel/resource/Sound/refresh.svg"
            width: 18
            height: width
            sourceSize: Qt.size(width * 2, height * 2)
            anchors{
                left: rect.left
                verticalCenter: rect.verticalCenter
            }
        }

        Text {
            id: detail
            text: i18n.tr("pc_refresh_list")
            color: LVColor.Text_Primary
            font: LVFont.ButtonRegular11
            anchors {
                left: loadImage.right
                leftMargin: 4
                verticalCenter: rect.verticalCenter
            }
        }
    }

    MouseArea {
        id: mouseArea
        anchors.fill: parent
        hoverEnabled: true
        onClicked: {
            MusicPreviewControlViewModel.stopPlay()
            baseViewModel.refresh()
        }
    }
}
