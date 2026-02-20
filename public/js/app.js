// amorphic CRM JavaScript

document.addEventListener('DOMContentLoaded', function() {
    // Auto-hide alerts after 5 seconds
    const alerts = document.querySelectorAll('.alert-dismissible');
    alerts.forEach(alert => {
        setTimeout(() => {
            alert.classList.remove('show');
        }, 5000);
    });
    
    // Confirm dangerous actions
    document.querySelectorAll('[data-confirm]').forEach(el => {
        el.addEventListener('click', function(e) {
            if (!confirm(this.dataset.confirm)) {
                e.preventDefault();
            }
        });
    });
    
    // Auto-calculate quote totals
    const subtotalInput = document.querySelector('input[name="subtotal"]');
    const discountInput = document.querySelector('input[name="discount"]');
    const totalInput = document.querySelector('input[name="total"]');
    
    if (subtotalInput && discountInput && totalInput) {
        const calculateTotal = () => {
            const subtotal = parseFloat(subtotalInput.value) || 0;
            const discount = parseFloat(discountInput.value) || 0;
            totalInput.value = (subtotal - discount).toFixed(2);
        };
        
        subtotalInput.addEventListener('input', calculateTotal);
        discountInput.addEventListener('input', calculateTotal);
    }
});
