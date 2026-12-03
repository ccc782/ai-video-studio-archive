@import QtQuick
import QtQuick.Controls
import FusionUI
import VECreator
import FunctionPanel

InspectorConatiner {
    id: root

    anchors.fill: parent

    viewModel: TCDraftInspectorContainerViewModel{}
    // default background style
    Item {
        anchors.fill: parent
        
        QUIShapeRectangle {
            id: topBar
            anchors {
                top: parent.top
                left: parent.left
                right: parent.right
            }
            
            height: 42
            
            color: LVColor.Black4_BG_Level4
            
            leftTopRadius: 8
            rightTopRadius: 8
        }
        
        QUIShapeRectangle {
            anchors {
                top: topBar.bottom
                left: parent.left
                right: parent.right
                bottom: parent.bottom
            }
            
            color: LVColor.Black1_BG_Level3
            
            leftBottomRadius: 8
            rightBottomRadius: 8
        }
        
        
    }
}
