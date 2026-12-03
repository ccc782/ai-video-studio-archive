}import QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FeedFlow
import FunctionPanel

import VECreator
import FusionUI
PanelSettingCommonView {
    id: root
    
    anchors.fill: parent
    
    viewModel: DraftInspectorVideoInTemplateViewModel{}

    Component.onCompleted: {
        viewModel.onComponentCompleted()
    }
}
