import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import FusionUI
import TemplatePublish
import SceneManager
import SceneManager

LVMenu {
    id: root

    property TemplatePublishEntranceViewModel publishViewModel : null
    property bool inExport: false

    title: i18n.tr("pc_post_template")

    signal itemTriggered(string publish_type)

    Action {
        text: publishViewModel?.publishEnable ? (CAPCUT ? i18n.tr("pc_template_short_video_template") : i18n.tr("pc_post_as_template")) : "_hide_"
        onTriggered: {
            root.itemTriggered("normal")
            publishViewModel?.onClickedNormalTemplate();
        }
    }
    Action {
        text: publishViewModel?.commercePublishEnable ? (CAPCUT ? i18n.tr("pc_template_marketing_template") : i18n.tr("pc_post_to_template_business")) : "_hide_"
        onTriggered: {
            root.itemTriggered("commerce")
            publishViewModel?.onClickedCommerceTemplate();
        }
    }

    TemplatePublishMenuItem {
        text: publishViewModel?.teamPublishEnable ? i18n.tr("pc_template_release") : "_hide_"
        publishViewModel: root.publishViewModel
        onItemTriggered: {
            root.itemTriggered("cloud")
        }
        inExport: root.inExport
    }
}
