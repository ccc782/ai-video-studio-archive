oimport QtQuick
import FunctionPanel
import VECreator

PanelSettingCommonView {
    id: root

    anchors.fill: parent    

    // Rectangle {
    //     color: "red"

    //     anchors.fill: parent
    // }

    viewModel: TCDraftInspectorProjectConfigViewModel{}

    titleBarText: i18n.tr("pc_draft_param")
    
    controlBarVisible: false
}
