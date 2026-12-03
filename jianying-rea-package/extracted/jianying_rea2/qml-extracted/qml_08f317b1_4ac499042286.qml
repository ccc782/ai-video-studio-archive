import QtQuick
import FusionUI
import Export

LVToast {
    id: root
    property ExportToastViewModel viewModel: ExportToastViewModel{}

    x: root.viewModel.exportWindow.x + root.viewModel.exportWindow.width/2 - root.width/2
    y: root.viewModel.exportWindow.y
}
