pimport QtQuick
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

    titleStr: i18n.tr("pc_import_subdraft_notice_title")
    Component.onCompleted: {
        listModel.append({text: i18n.tr("pc_import_subdraft_notice_content_1")})
        listModel.append({text: i18n.tr(LVSystemInfo.isMobile ? "pc_import_subdraft_notice_content_2_pad" : "pc_import_subdraft_notice_content_2")})
        listModel.append({text: i18n.tr("pc_import_subdraft_notice_content_3")})
    }
}
