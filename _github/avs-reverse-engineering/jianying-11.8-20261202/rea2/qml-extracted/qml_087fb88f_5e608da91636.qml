vimport QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Window
import GeneralBiz
import FusionUI
import HomeScene
import VECreator
import GeneralBizUI


LocalDraftSelectDialog  {
    id: root

    importWithResourcesEnabled: true
    confirmBtnText: i18n.tr("pc_import")
    subtitleText: i18n.tr("pc_import_subdraft_select_notice")
}
