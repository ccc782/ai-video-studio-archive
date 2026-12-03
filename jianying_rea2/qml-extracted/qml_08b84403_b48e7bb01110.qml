^import FusionUI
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

    property VideoEyeCorrectViewModel viewModel : VideoEyeCorrectViewModel{}
    readonly property real itemMargin: 12
    readonly property real margin: 12
    readonly property real rowSpacing: 16
    readonly property real rowHeight: 22
    readonly property real valueLeftMargin: CAPCUT ? 68 : 56

    title: i18n.tr("pc_eye_contact_entrance")
    width: parent.width
    useReset: false
    useKeyFrame: false
    collapsible: false
    // alignKeyFrame: true

    useSummary: true
    summary: viewModel.summary
    checked: viewModel.enabled === VECConstKeys.CheckBoxOn
    isMix: viewModel.enabled === VECConstKeys.CheckBoxMix
    vipIdentifier: vip.eye_correction

    useHelp: true
    helpHint: i18n.tr("pc_eye_contact_guide")

    onCheckBtnClicked: {
        viewModel.enableEyeCorrect(!checked);
    }
}
