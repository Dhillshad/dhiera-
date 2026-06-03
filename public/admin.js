/* =========================================================================
   DHIÈRA - ADMIN DASHBOARD LOGIC CONTROLLER (GALLERY UPGRADE)
   ========================================================================= */

document.addEventListener('DOMContentLoaded', () => {

  const PASSCODE_KEY = 'dhiera_admin_passcode';
  let adminPasscode = sessionStorage.getItem(PASSCODE_KEY) || '';

  const adminGate = document.getElementById('admin-gate');
  const passcodeInput = document.getElementById('passcode-input');
  const loginBtn = document.getElementById('login-btn');
  const gateErrorMsg = document.getElementById('gate-error-msg');
  const logoutBtn = document.getElementById('logout-btn');

  // Verify passcode input
  const attemptLogin = async (passcode) => {
    try {
      const res = await fetch('/api/admin/orders', {
        headers: { 'x-admin-passcode': passcode }
      });

      if (res.ok) {
        sessionStorage.setItem(PASSCODE_KEY, passcode);
        adminPasscode = passcode;
        adminGate.classList.add('authenticated');
        gateErrorMsg.style.display = 'none';
        passcodeInput.value = '';
        loadDashboardData();
      } else {
        gateErrorMsg.style.display = 'block';
        sessionStorage.removeItem(PASSCODE_KEY);
      }
    } catch (err) {
      console.error("Login verification failed:", err);
      gateErrorMsg.textContent = "Server connection error.";
      gateErrorMsg.style.display = 'block';
    }
  };

  loginBtn.addEventListener('click', () => {
    attemptLogin(passcodeInput.value);
  });

  passcodeInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      attemptLogin(passcodeInput.value);
    }
  });

  logoutBtn.addEventListener('click', () => {
    sessionStorage.removeItem(PASSCODE_KEY);
    adminPasscode = '';
    adminGate.classList.remove('authenticated');
  });

  if (adminPasscode) {
    attemptLogin(adminPasscode);
  }

  // =========================================================================
  // TAB SELECTION NAVIGATION
  // =========================================================================
  const tabButtons = document.querySelectorAll('.admin-tab-btn');
  const tabPanels = document.querySelectorAll('.admin-tab-panel');

  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      tabButtons.forEach(b => b.classList.remove('active'));
      tabPanels.forEach(p => p.classList.remove('active'));

      btn.classList.add('active');
      const targetPanel = document.getElementById(btn.getAttribute('data-tab'));
      targetPanel.classList.add('active');

      if (btn.getAttribute('data-tab') === 'orders-panel') {
        loadOrders();
      } else if (btn.getAttribute('data-tab') === 'inventory-panel') {
        loadInventory();
      }
    });
  });

  // =========================================================================
  // DASHBOARD DATA FETCHERS
  // =========================================================================
  async function loadDashboardData() {
    await loadStats();
    await loadOrders();
    await loadInventory();
  }

  // A. Stats Cards
  async function loadStats() {
    try {
      const pRes = await fetch('/api/products');
      const oRes = await fetch('/api/admin/orders', {
        headers: { 'x-admin-passcode': adminPasscode }
      });

      if (pRes.ok && oRes.ok) {
        const products = await pRes.json();
        const orders = await oRes.json();

        document.getElementById('stat-designs').textContent = products.length;
        document.getElementById('stat-orders').textContent = orders.length;

        let totalRevenue = 0;
        orders.forEach(order => {
          if (order.status !== 'Cancelled') {
            const priceInt = parseInt(order.price.replace(/[^\d]/g, '')) || 0;
            totalRevenue += priceInt;
          }
        });
        document.getElementById('stat-sales').textContent = `₹${totalRevenue.toLocaleString()}`;

        let lowStockCount = 0;
        products.forEach(p => {
          if (p.stock <= 3) lowStockCount++;
        });
        const lowStockEl = document.getElementById('stat-lowstock');
        const lowStockIcon = document.getElementById('stat-stock-icon');
        lowStockEl.textContent = lowStockCount;

        if (lowStockCount > 0) {
          lowStockIcon.classList.add('warning');
        } else {
          lowStockIcon.classList.remove('warning');
        }
      }
    } catch (err) {
      console.error("Failed to load statistics:", err);
    }
  }

  // B. Customer Orders Tab
  const ordersTableBody = document.getElementById('orders-table-body');
  
  async function loadOrders() {
    try {
      const res = await fetch('/api/admin/orders', {
        headers: { 'x-admin-passcode': adminPasscode }
      });

      if (!res.ok) throw new Error("Unauthorized");

      const orders = await res.json();
      ordersTableBody.innerHTML = '';

      if (orders.length === 0) {
        ordersTableBody.innerHTML = `<tr><td colspan="9" class="text-center">No orders have been placed yet.</td></tr>`;
        return;
      }

      orders.forEach(order => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td>#${order.id}</td>
          <td style="font-size: 0.8rem; color: var(--color-text-muted);">${order.date}</td>
          <td><strong>${order.customer_name}</strong></td>
          <td>
            <a href="https://wa.me/${order.whatsapp}" target="_blank" class="text-whatsapp">
              <i class="fa-brands fa-whatsapp"></i> ${order.whatsapp}
            </a>
          </td>
          <td>
            <span class="product-code" style="margin-bottom:0;">${order.product_id ? 'ID: '+order.product_id : ''}</span>
            <div style="font-weight: 500;">${order.product_name}</div>
          </td>
          <td><span class="size-chip active" style="width:30px; height:30px; font-size:0.75rem;">${order.size}</span></td>
          <td style="font-weight:600;">${order.price}</td>
          <td>
            <span class="order-status ${order.status.toLowerCase()}">${order.status}</span>
          </td>
          <td>
            <select class="status-select" data-id="${order.id}">
              <option value="Pending" ${order.status === 'Pending' ? 'selected' : ''}>Pending</option>
              <option value="Shipped" ${order.status === 'Shipped' ? 'selected' : ''}>Shipped</option>
              <option value="Cancelled" ${order.status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
            </select>
          </td>
        `;
        ordersTableBody.appendChild(tr);
      });

      document.querySelectorAll('.status-select').forEach(select => {
        select.addEventListener('change', async (e) => {
          const orderId = e.target.getAttribute('data-id');
          const newStatus = e.target.value;
          await updateOrderStatus(orderId, newStatus);
        });
      });

    } catch (err) {
      ordersTableBody.innerHTML = `<tr><td colspan="9" class="text-center" style="color:red;">Error loading orders.</td></tr>`;
    }
  }

  async function updateOrderStatus(orderId, status) {
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-passcode': adminPasscode
        },
        body: JSON.stringify({ status })
      });

      if (res.ok) {
        await loadStats();
        await loadOrders();
      } else {
        alert("Failed to update status.");
      }
    } catch (err) {
      console.error(err);
    }
  }

  // C. Inventory Management Panel
  const inventoryTableBody = document.getElementById('inventory-table-body');

  async function loadInventory() {
    try {
      const res = await fetch('/api/products');
      const products = await res.json();
      
      inventoryTableBody.innerHTML = '';

      if (products.length === 0) {
        inventoryTableBody.innerHTML = `<tr><td colspan="8" class="text-center">No products in catalog.</td></tr>`;
        return;
      }

      products.forEach(p => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td>
            <div style="display:flex; flex-direction:column; gap:4px; align-items:center;">
              <img src="${p.img}" alt="" class="mini-product-img" title="Front">
              <span style="font-size:0.6rem; color:var(--color-text-muted);">Front</span>
            </div>
          </td>
          <td><strong>${p.code}</strong></td>
          <td><input type="text" class="inline-edit-name" value="${p.name}" style="padding:6px; border:1px solid #ddd; width:150px; border-radius:4px;"></td>
          <td>
            <select class="inline-edit-cat" style="padding:6px; border:1px solid #ddd; border-radius:4px;">
              <option value="Kurtis" ${p.category === 'Kurtis' ? 'selected' : ''}>Kurtis</option>
              <option value="Co-Ord Sets" ${p.category === 'Co-Ord Sets' ? 'selected' : ''}>Co-Ord Sets</option>
              <option value="Tunics" ${p.category === 'Tunics' ? 'selected' : ''}>Tunics</option>
              <option value="Daily Wear" ${p.category === 'Daily Wear' ? 'selected' : ''}>Daily Wear</option>
              <option value="Party Wear" ${p.category === 'Party Wear' ? 'selected' : ''}>Party Wear</option>
            </select>
          </td>
          <td><input type="number" class="inline-edit-input inline-price" value="${p.price}"></td>
          <td>
            <input type="number" class="inline-edit-input inline-stock" value="${p.stock}" style="${p.stock <= 3 ? 'border-color:red; background-color:#FFEBEE; font-weight:bold;' : ''}">
            <div style="font-size: 0.7rem; color: ${p.stock <= 3 ? 'red' : 'green'}; margin-top:2px;">
              ${p.stock === 0 ? 'Out of Stock' : (p.stock <= 3 ? 'Low Stock' : 'Available')}
            </div>
          </td>
          <td><textarea class="inline-edit-desc" style="padding:6px; border:1px solid #ddd; width:220px; font-size:0.8rem; border-radius:4px;" rows="2">${p.description || ''}</textarea></td>
          <td style="text-align: center;">
            <div style="display:flex; flex-direction:column; gap:8px;">
              <button class="btn-action btn-save save-inventory-btn" data-id="${p.id}"><i class="fa-solid fa-floppy-disk"></i> Save</button>
              <button class="btn-action btn-delete delete-inventory-btn" data-id="${p.id}"><i class="fa-solid fa-trash"></i> Delete</button>
            </div>
          </td>
        `;
        inventoryTableBody.appendChild(tr);
      });

      document.querySelectorAll('.save-inventory-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          const productId = btn.getAttribute('data-id');
          const row = btn.closest('tr');
          const name = row.querySelector('.inline-edit-name').value;
          const category = row.querySelector('.inline-edit-cat').value;
          const price = row.querySelector('.inline-price').value;
          const stock = row.querySelector('.inline-stock').value;
          const description = row.querySelector('.inline-edit-desc').value;

          await updateProductDetails(productId, { name, category, price, stock, description });
        });
      });

      document.querySelectorAll('.delete-inventory-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          const productId = btn.getAttribute('data-id');
          if (confirm("Are you sure you want to delete this product from your catalog?")) {
            await deleteProduct(productId);
          }
        });
      });

    } catch (err) {
      console.error(err);
      inventoryTableBody.innerHTML = `<tr><td colspan="8" class="text-center" style="color:red;">Error loading inventory.</td></tr>`;
    }
  }

  async function updateProductDetails(productId, data) {
    try {
      const res = await fetch(`/api/admin/products/${productId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-passcode': adminPasscode
        },
        body: JSON.stringify(data)
      });

      if (res.ok) {
        alert("Product updated successfully in catalog!");
        await loadDashboardData();
      } else {
        alert("Failed to update product details.");
      }
    } catch (err) {
      console.error(err);
    }
  }

  async function deleteProduct(productId) {
    try {
      const res = await fetch(`/api/admin/products/${productId}`, {
        method: 'DELETE',
        headers: { 'x-admin-passcode': adminPasscode }
      });

      if (res.ok) {
        await loadDashboardData();
      } else {
        alert("Failed to delete product.");
      }
    } catch (err) {
      console.error(err);
    }
  }

  // =========================================================================
  // D. ADD NEW PRODUCT WITH UPLOADS (FRONT, LEFT, RIGHT)
  // =========================================================================
  const addProductForm = document.getElementById('add-product-form');
  
  const imageFileInput = document.getElementById('p-image-file');
  const imageUploadPreview = document.getElementById('image-upload-preview');
  
  const imageFileInputLeft = document.getElementById('p-image-file-left');
  const imageUploadPreviewLeft = document.getElementById('image-upload-preview-left');
  
  const imageFileInputRight = document.getElementById('p-image-file-right');
  const imageUploadPreviewRight = document.getElementById('image-upload-preview-right');

  const addFeatureRowBtn = document.getElementById('add-feature-row-btn');
  const featuresListBuilder = document.getElementById('features-list-builder');

  // Preview local image files on select
  const setupPreview = (input, previewContainer) => {
    input.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (event) => {
          previewContainer.innerHTML = `<img src="${event.target.result}" alt="Preview">`;
        };
        reader.readAsDataURL(file);
      } else {
        previewContainer.innerHTML = `<span class="preview-placeholder">No file selected</span>`;
      }
    });
  };

  setupPreview(imageFileInput, imageUploadPreview);
  setupPreview(imageFileInputLeft, imageUploadPreviewLeft);
  setupPreview(imageFileInputRight, imageUploadPreviewRight);

  // Feature Builder Row Adder
  addFeatureRowBtn.addEventListener('click', () => {
    const div = document.createElement('div');
    div.className = 'feature-input-row';
    div.innerHTML = `
      <input type="text" class="p-feature" placeholder="e.g. Wash Care: Dry Clean" style="flex-grow: 1;">
      <button type="button" class="btn-action btn-delete" onclick="this.parentElement.remove()">Remove</button>
    `;
    featuresListBuilder.appendChild(div);
  });

  // Submit Product logic
  addProductForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = document.getElementById('p-name').value;
    const code = document.getElementById('p-code').value;
    const category = document.getElementById('p-category').value;
    const price = document.getElementById('p-price').value;
    const stock = document.getElementById('p-stock').value;
    const description = document.getElementById('p-desc').value;

    const features = [];
    document.querySelectorAll('.p-feature').forEach(input => {
      if (input.value.trim() !== '') {
        features.push(input.value.trim());
      }
    });

    const fileFront = imageFileInput.files[0];
    const fileLeft = imageFileInputLeft.files[0];
    const fileRight = imageFileInputRight.files[0];

    if (!fileFront) {
      alert("Please upload a front view product image!");
      return;
    }

    // Helper function to upload single file
    const uploadSingleFile = async (file) => {
      const formData = new FormData();
      formData.append('image', file);

      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: { 'x-admin-passcode': adminPasscode },
        body: formData
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || "Image file upload failed.");
      }

      const data = await res.json();
      return data.imagePath;
    };

    try {
      // 1. Upload Front Image
      const imgPath = await uploadSingleFile(fileFront);

      // 2. Upload Left/Right Side Images (optional, default to front if empty)
      let imgPathLeft = imgPath;
      let imgPathRight = imgPath;

      if (fileLeft) {
        imgPathLeft = await uploadSingleFile(fileLeft);
      }
      if (fileRight) {
        imgPathRight = await uploadSingleFile(fileRight);
      }

      // 3. Submit the product specifications JSON
      const productBody = {
        name,
        category,
        code,
        price,
        description,
        features,
        stock,
        img: imgPath,
        img_left: imgPathLeft,
        img_right: imgPathRight
      };

      const productRes = await fetch('/api/admin/products', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-passcode': adminPasscode
        },
        body: JSON.stringify(productBody)
      });

      const productData = await productRes.json();

      if (productRes.ok) {
        alert("Product added successfully with all image views!");
        addProductForm.reset();
        
        imageUploadPreview.innerHTML = `<span class="preview-placeholder">No file selected</span>`;
        imageUploadPreviewLeft.innerHTML = `<span class="preview-placeholder">No file selected</span>`;
        imageUploadPreviewRight.innerHTML = `<span class="preview-placeholder">No file selected</span>`;

        featuresListBuilder.innerHTML = `
          <div class="feature-input-row">
            <input type="text" class="p-feature" placeholder="e.g. Fabric: Premium Soft Modest Blend" style="flex-grow: 1;">
            <button type="button" class="btn-action btn-delete" onclick="this.parentElement.remove()">Remove</button>
          </div>
        `;
        
        document.querySelector('.admin-tab-btn[data-tab="inventory-panel"]').click();
      } else {
        alert(productData.error || "Failed to create product.");
      }

    } catch (err) {
      console.error(err);
      alert(err.message || "An error occurred while creating product.");
    }
  });

});
