"import QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FunctionPanel

import VECreator
import GeneralBizUI
PanelSettingCommonViewContentColumn {
    id: root

    property DraftInspectorVideoTemplateTextViewModel viewModel: DraftInspectorVideoTemplateTextViewModel{}

    Item {
        id: topMarginItem
        width: parent.width
        height: 16
    }
    
    CommonTextAreaList {
        id: textList

        anchors {
            left: parent.left
            right: parent.right
            leftMargin: 12
            rightMargin: 12
        }

        viewModel: root.viewModel
    }

    Item {
        id: bottomMarginItem
        width: parent.width
        height: 12
    }
    
    Component.onCompleted: {
        viewModel.onComponentCompleted()
    }
    
    Connections {
        target: viewModel
        
        function onPositionViewAtIndex(index) {
            root.positionViewAtItem(textList.itemAt(index))
        }
    }
}
