limport QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FeedFlow
import FunctionPanel

import VECreator
PanelSettingCommonView {
    id: root
    
    anchors.fill: parent
    
    viewModel: DraftInspectorProjectConfigViewModel{}

    titleBarText: i18n.tr("pc_draft_param")
    
    controlBarVisible: false
}
