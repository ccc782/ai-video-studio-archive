`import QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FusionUI
import FeedFlow
import FunctionPanel
import VECreator

import GeneralBizUI
PanelSettingCommonView {
    id: root
    
    anchors.fill: parent
    
    titleBarVisible:false
    
    viewModel: TCDraftInspectorCaptionTextViewModel{}
}
