import QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FunctionPanel

import VECreator
import GeneralBizUI

PanelSettingCommonViewContentItem {
    id: root

    property InspectorTypeTextInSubDraftViewModel viewModel: InspectorTypeTextInSubDraftViewModel{}

    CommonTextAreaListView {
        id: textAreaListView
        anchors.fill: parent
        anchors.leftMargin: 12
        viewModel: root.viewModel
    }
    
    Component.onCompleted: {
        viewModel.onComponentCompleted()
    }
    
    Connections {
        target: viewModel
        
        function onPositionViewAtIndex(index) {
            root.positionViewAtItem(textAreaListView.itemAt(index))
        }
    }
}
