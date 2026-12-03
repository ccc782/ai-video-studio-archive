import QtQuick
import QtQuick.Controls
import GeneralBiz
import FunctionPanel

import VECreator
import GeneralBizUI
import FusionUI
import VipBiz

Item {
    id: root
    property int progress: 0
    property bool checked: false
    property int index: 0
    property string text: ""
    property bool isEnableMix: false
    property bool isModeMix: false
    property string titleTips: ""

    signal checkedBtnClicked(bool checked, int index)
    signal interpolationTypeSelect(int index)

    function changedSelectIndex(index) {
        interpolationTypeSelector.selectedIndex = index
    }
    
    onIsModeMixChanged: {
        interpolationTypeSelector.isMix = root.isModeMix
    }

    PanelSettingsGroup {
        id: frameInterpolationGroup
        title: i18n.tr("smart_frame_complement")
        dataHeight: interpolationTypeSelector.height + 12
        checked: root.checked
        isMix: root.isEnableMix
        width: parent.width
        useReset: false
        useKeyFrame: false
        alignKeyFrame: false
        collapsed: !checked
        visible: true
        useSummary: false
        showDisableTips: false
        summary: ""
        titleTips: root.titleTips
        opacity: enabled ? 1 : 0.3
        vipIdentifier: vip.smooth_slow_motion

        extraComponent: Text {
            text: root.text
            color: LVColor.Grey1
            font: LVFont.SubtitleRegular11
            visible: root.text.length > 0
        }

        onCheckBtnClicked: {
            root.checked = !root.checked
            root.checkedBtnClicked(root.checked, interpolationTypeSelector.selectedIndex)
            if (root.checked) {
                collapsed = false
            }
            vip.trackVipFunctionDetails(vip.smooth_slow_motion, "click")
            if (checked) {
                vip.trackVipFunctionDetails(vip.smooth_slow_motion, "use")
            }
        }

        onVisibleChanged: {
            if(!visible)return
            vip.trackVipFunctionDetails(vip.smooth_slow_motion, "show")
        }

        VEComboBox {
            id: interpolationTypeSelector
            items: [i18n.tr("pc_frame_fusion"), i18n.tr("pc_optical_flow_method")]
            itemTips: [i18n.tr("pc_faster_alogrithmic_synthesis"), i18n.tr("pc_optical_flow_method_notes")]
            selectedIndex: root.index
            width: parent.width
            height: 22
            y: 34
            enabled: root.isEnableMix ? false : parent.checked
            opacity: enabled ? 1 : 0.3
            backgroundColor: LVColor.Fill_Button_Level2
            isMix: root.isModeMix

            onSelectIndexChanged: {
                root.interpolationTypeSelect(interpolationTypeSelector.selectedIndex)
            }
        }
    }
}
