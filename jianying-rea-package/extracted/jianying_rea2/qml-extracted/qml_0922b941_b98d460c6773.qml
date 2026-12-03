Wimport QtQuick
import QtQuick.Controls
import FusionUI
import ArticleVideo

GradientItem {
    property alias borderRadius: border.radius
    
    maskItem: Rectangle {
        id: border
        anchors.fill: parent
        border.color: "white"
        border.width: 1
        color: "transparent"
        radius: 6
    }
}
