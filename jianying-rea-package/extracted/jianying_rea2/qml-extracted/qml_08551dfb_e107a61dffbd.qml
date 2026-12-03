import QtQuick
import QtQuick.Controls
import GeneralBiz
import FusionUI
import VECreator

Rectangle {
    id: root
    Accessible.name: "ImportBtn"
    Text {
        Accessible.description: "ImportBtn"
    }
    
    signal importBtnClicked()
    
    width: 18
    height: width
    radius: width / 2
    visible: true

    Image {
        id: addImage
        source: "qrc:/MaterialPanel/resource/Base/add.svg"
        anchors.centerIn: parent
        width: 18
        height: 18
        sourceSize: Qt.size(width * 2, height * 2)
    }

    MouseArea {
        id: importBtnArea

        anchors.fill: parent
        acceptedButtons: Qt.LeftButton
        
        onClicked: (mouse) => {
            importBtnClicked()
        }
    }
}
