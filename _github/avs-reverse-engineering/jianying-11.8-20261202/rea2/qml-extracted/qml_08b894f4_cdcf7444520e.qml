import QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FunctionPanel

import VECreator
import Purchase
import FusionUI
PanelSettingCommonViewContentItem {
    id: root

    property var viewModel: DraftInspectorVideoScreenViewModel{}

    useInternalFlickable: true
    
    embeddedControlBarView: {
        if (viewModel.isTemplateCombinated && !viewModel.isCommerceTemplate && viewModel.isTemplateNeedPurchase) {
            return videoSettingView.controlBarContainer
        } else if (videoSettingView.beautyControlContainerVisible) {
            return videoSettingView.beautyControleContainer
        }
        return null
    }

    VideoSettingSubView {
        id: videoSettingView

        anchors.fill: parent
        useExperimentBasicSetting: root.viewModel.useExperimentBasicSetting
        showSmartQualityTab: root.viewModel.showSmartQualityTab
    }

    Connections {
        target: videoSettingView
        function onSubViewReady(subViewModel) {
            root.viewModel.addSubViewModel(subViewModel)
        }
        function onSubViewDestroy(subViewModel) {
            root.viewModel.removeSubViewModel(subViewModel)
        }
    }

    Connections {
        target: viewModel
        function onUpdated() {
            videoSettingView.update(root.viewModel.isMultiSelect(),
                                    root.viewModel.isMainTrackVideo(),
                                    root.viewModel.isContainAiAvadar(),
                                    root.viewModel.isContainRealSceneAvatar(),
                                    root.viewModel.isDigitalHumanEnabled(),
                                    root.viewModel.isBeautyEnabled())
        }
    }
}
