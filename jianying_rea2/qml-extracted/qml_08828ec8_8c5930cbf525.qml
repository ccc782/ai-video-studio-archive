-import QtQuick
import FunctionPanel
import MaterialPanel

Item {
    id: root

    property AIContentLocalEditMaterialViewModel viewModel: AIContentLocalEditMaterialViewModel {}
    property AIMultimodalVideoViewModel generateViewModel: AIMultimodalVideoViewModel {
        Component.onCompleted: {
            root.generateViewModel.setPanelSceneForQml(AIMultimodalVideoViewModel.MaterialEdit, root.viewModel.sourceSegmentId())
        }
    }

    Component.onCompleted: {
        root.viewModel.setGenerateViewModel(root.generateViewModel)
    }

    function prepare(forceSyncReference) {
        baseView.prepare(forceSyncReference)
    }

    AIContentLocalEditBaseView {
        id: baseView
        anchors.fill: parent
        viewModel: root.viewModel
        generateViewModel: root.generateViewModel
        firstReferenceDeletable: true
        editObjectRequired: true
        editObjectLabel: i18n.tr("pc_ai_edit_edit_target")
        editObjectReferenceTypes: "video"
        normalReferenceTypes: "video|image|audio"
        panelScene: AIMultimodalVideoViewModel.MaterialEdit
        timestampEditAvailable: false
        timestampEditEnabled: false
        autoSyncSelectedSegmentReference: false
        assetEntryVisible: false
        atMenuEnabled: true
    }
}
