2import QtQuick
import QtQuick.Window
import VECreator
import FusionUI

Rectangle {
    id: root
    z: 100
    color: LVColor.Black1
    property string imagePath: ""
    property rect renderRect: Qt.rect(0, 0, 100, 100)
    Item {
        x: root.renderRect.x
        y: root.renderRect.y
        width: root.renderRect.width
        height: root.renderRect.height
        Image {
            anchors.fill: parent
            source: root.imagePath
            fillMode: Image.PreserveAspectFit
            cache:false
        }
    }
}
