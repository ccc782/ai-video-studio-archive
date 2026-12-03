import QtQuick
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import HomeScene

import VECreator
import account_service
QUIShapeRectangle {
    id : root
    property EnterpriseManagementTabViewModel tabViewModel: null
    anchors {
        fill: parent
    }

    onTabViewModelChanged: {
        if (tabViewModel != null) {
            tabViewModel.setSubInspectorContentView(inspector)
        }
    }

    QUIShapeRectangle {
        id: inspector
        anchors.fill: parent
    }
}
