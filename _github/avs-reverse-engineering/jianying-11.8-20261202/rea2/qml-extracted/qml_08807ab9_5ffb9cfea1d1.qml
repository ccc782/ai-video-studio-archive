Simport QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import MaterialPanel
import Player

import VECreator
import GeneralBizUI
GuideDialog {
    id: root

    titleStr: i18n.tr("pc_preset_learning_tilte_1")
    
    Component.onCompleted: {
        listModel.append({text: "• " + i18n.tr(LVSystemInfo.isMobile ? "pc_preset_learning_content_1_pad" : "pc_preset_learning_content_1")})
        listModel.append({text: "• " + i18n.tr("pc_preset_learning_content_2")})
        listModel.append({text: "• " + i18n.tr(LVSystemInfo.isMobile ? "pc_preset_learning_content_3_pad" : "pc_preset_learning_content_3")})
        listModel.append({text: "• " + i18n.tr("pc_preset_learning_content_4")})
        listModel.append({text: "• " + i18n.tr("pc_preset_learning_content_5")})
    }
}
