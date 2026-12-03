Fimport QtQuick
import QtQuick.Controls
import GeneralBiz
import FusionUI
import VECreator


Item {
    id: root
    
    property real underlineHeight: 1
    property real underlineX: 1
    property real underlineY: 1
    property real underlineWidth: 1
    property var underlineColor: "#F2C921"
    
    Rectangle {
        id: underLineRect
        
        x: root.underlineX
        y: root.underlineY
        width: root.underlineWidth
        height: root.underlineHeight
        
        color: underlineColor

        clip: false
    }
    
}
