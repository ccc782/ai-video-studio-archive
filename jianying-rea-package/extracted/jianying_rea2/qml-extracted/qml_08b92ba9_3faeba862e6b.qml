limport FusionUI
import FunctionPanel
import Purchase 1.0
import Qt5Compat.GraphicalEffects
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import VECreator
import GeneralBiz
import GeneralBizUI
import VipBiz

PanelSettingsGroup {
    id: root

    property VideoStableViewModel viewModel : VideoStableViewModel{}
    readonly property real itemMargin: 12
    readonly property real margin: 12
    readonly property real rowSpacing: 16
    readonly property real rowHeight: 22
    readonly property real valueLeftMargin: CAPCUT ? 68 : 56

    title: i18n.tr("pc_video_stabilization")
    dataHeight: expandComponentLoader.implicitHeight
    width: parent.width
    useReset: false
    useKeyFrame: false
    alignKeyFrame: true

    useSummary: true
    summary: viewModel.algState.summary
    checked: viewModel.algState.enabled === VECConstKeys.CheckBoxOn
    isMix: viewModel.algState.enabled === VECConstKeys.CheckBoxMix
    vipIdentifier: vip.stable
    onCheckBtnClicked: {
        viewModel.enableAntiShaking(!checked)
        vip.trackVipFunctionDetails(vip.stable, "click")
        if (checked) {
            vip.trackVipFunctionDetails(vip.stable, "use")
        }
    }
    onVisibleChanged: {
        if(!visible)return
        vip.trackVipFunctionDetails(vip.stable, "show")
    }
    function hideAllPopup() {
        expandComponentLoader.item?.hideAllPopup()
    }

    expandComponent: Item {
        height: root.rowHeight
        enabled: root.checked

        function hideAllPopup() {
            antiShakingTypeSelector.closePopup()
        }

        Connections {
            target: root.viewModel
            function onAntiShakingTypeIndexChanged(value) {
                antiShakingTypeSelector.selectedIndex = value
            }
            function onAntiShakingTypeIndexMixChanged(value) {
                antiShakingTypeSelector.isMix = value
            }
        }

        PanelTableRowItem {
            text: i18n.tr("anti-shake_level")
            contentItem: VEComboBox {
                id: antiShakingTypeSelector
                items: [i18n.tr("recommend"), i18n.tr("minimum_crop"), i18n.tr("most_stable")]
                height: root.rowHeight
                popUpClosePolicy: Popup.CloseOnEscape | Popup.CloseOnPressOutside
                opacity: enabled ? 1 : 0.3
                onSelectIndexChanged: {
                    root.viewModel.updateAntiShakingTypeIndex(antiShakingTypeSelector.selectedIndex)
                }

                Connections {
                    target: root.viewModel
                    function onAntiShakingTypeIndexChanged(value) {
                        antiShakingTypeSelector.selectedIndex = value
                    }
                    function onAntiShakingTypeIndexMixChanged(value) {
                        antiShakingTypeSelector.isMix = value
                    }
                    Component.onCompleted: {
                        onAntiShakingTypeIndexChanged(root.viewModel.antiShakingTypeIndex)
                    }
                }
            }
        }
    }
}
